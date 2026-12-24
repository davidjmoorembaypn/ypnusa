import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-moves-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import type { AiToolCall } from "./ai/provider";
import { executeUpdateMyBorrower, followUpDay } from "./ai/borrower-update-tool";
import { decideDispatch, dispatchCerebroMessages } from "./cerebro-dispatch";
import { DUE_DRAFT_NOTE, runCerebroDesk } from "./cerebro-desk";
import { decideQueuedAction } from "./cerebro-queue";
import { trackerViewFor, updateTrackedBorrower } from "./borrower-tracker";
import { readDb, writeDb } from "./db";
import { finishMove, gameFor, MOVE_POINTS, movesFor, type MoveViewer } from "./moves";
import type { BorrowerLeadRecord, CrmLeadRecord, LoanOfficerRecord } from "./types";

// 11 AM Pacific on a Wednesday.
const NOW = new Date("2026-12-23T19:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const viewer: MoveViewer = { sub: "acct_lo", email: "dana@valleyhome.co", role: "mlo", status: "active" };

const officer: LoanOfficerRecord = {
  ...readDb().loanOfficers[0],
  id: viewer.sub,
  name: "Dana Reyes",
  email: viewer.email,
  nmlsId: "445566",
  company: "Valley Home Loans",
  companyNmlsId: "778899",
  licenses: [{ state: "CA", type: "mlo" }],
  weeklyWindows: [],
  calendarTimeZone: "America/Los_Angeles",
  cerebroReplyMode: "live",
  googleRefreshToken: "enc:x",
  reviewUrl: "https://g.page/r/abc",
};

function borrower(id: string, name: string, over: { crm?: Partial<CrmLeadRecord>; answers?: Record<string, unknown>; createdAt?: string; loId?: string } = {}) {
  writeDb((db) => {
    db.borrowerLeads.push({
      id,
      createdAt: over.createdAt ?? daysAgo(3),
      assignedLoId: over.loId ?? viewer.sub,
      crmLeadId: `crm_${id}`,
      answers: { name, email: `${id}@mail.co`, phone: "559-555-0142", zip: "93291", contactConsent: true, purchaseRefiIntent: "purchase", loanProgram: "FHA", ...over.answers },
      qualification: {},
    } as unknown as BorrowerLeadRecord);
    db.crmLeads.push({ id: `crm_${id}`, createdAt: daysAgo(3), borrowerLeadId: id, assignedLoId: over.loId ?? viewer.sub, status: "new_lead", notes: [], qualificationSnapshot: {}, ...over.crm } as unknown as CrmLeadRecord);
  });
}

beforeEach(() => {
  writeDb((db) => {
    db.borrowerLeads = [];
    db.crmLeads = [];
    db.cerebroActions = [];
    db.appointments = [];
    db.followUps = [];
    db.officerProgress = [];
    db.chatSessions = [];
    db.loanOfficers = [officer, { ...officer, id: "acct_other", email: "other@valleyhome.co" }];
    db.agentOnboarding = [{ userId: viewer.sub, officerProfile: { fullName: "Dana Reyes", nmlsId: "445566", phone: "5595550100", company: "Valley Home Loans", companyNmlsId: "778899", licenses: [{ state: "CA", type: "mlo" }] } } as unknown as (typeof db.agentOnboarding)[number]];
    db.localListings = [{ userId: viewer.sub, hideAddress: false, done: ["google"], updatedAt: daysAgo(1) }];
  });
});

const keys = () => movesFor(viewer, NOW).moves.map((move) => move.key);

describe("moves", () => {
  it("asks a brand-new account for its profile first and nothing Cerebro can't back up yet", () => {
    const fresh = movesFor({ sub: "acct_new", email: "new@x.co", role: "mlo", status: "none" }, NOW);
    assert.equal(fresh.moves[0].key, "setup:profile");
    assert.ok(!fresh.moves.some((move) => move.key.startsWith("gpost:") || move.key.startsWith("listing:")));
  });

  it("offers a call for a new borrower who agreed to be contacted, and only to their own officer", () => {
    borrower("maria", "Maria Lopez");
    borrower("noconsent", "Nora King", { answers: { contactConsent: false } });
    borrower("elsewhere", "Eli Other", { loId: "acct_other" });
    const calls = movesFor(viewer, NOW).moves.filter((move) => move.kind === "call");
    assert.deepEqual(calls.map((move) => move.key), ["call:maria:new"]);
  });

  it("records a call: stage, next follow-up and points, once", () => {
    borrower("maria", "Maria Lopez");
    const done = finishMove(viewer, "call:maria:new", "talked", NOW);
    assert.ok(done.ok);
    assert.equal(done.state.pay.gained >= MOVE_POINTS.call, true);
    const crm = readDb().crmLeads[0];
    assert.equal(crm.status, "contacted");
    assert.equal(crm.followUpOn, "2026-12-30");
    assert.ok(!keys().some((key) => key.startsWith("call:maria")));
    assert.deepEqual(finishMove(viewer, "call:maria:new", "talked", NOW), { ok: false, code: "NOT_FOUND", error: "That one is already done." });
  });

  it("won't finish another officer's move or a made-up one", () => {
    borrower("eli", "Eli Other", { loId: "acct_other" });
    assert.equal(finishMove(viewer, "call:eli:new", "talked", NOW).ok, false);
    assert.equal(finishMove(viewer, "setup:zip", "talked", NOW).ok, false);
    assert.equal(readDb().crmLeads[0].status, "new_lead");
  });

  it("checks a loan that hasn't moved in a week, and leaves one a CRM keeps alone", () => {
    borrower("pat", "Pat Lee", { crm: { status: "underwriting", stageUpdatedAt: daysAgo(9) } });
    borrower("sam", "Sam Roe", { crm: { status: "underwriting", stageUpdatedAt: daysAgo(9), crmUpdatedAt: daysAgo(9) } });
    borrower("kim", "Kim Fox", { crm: { status: "underwriting", stageUpdatedAt: daysAgo(2) } });
    const stages = movesFor(viewer, NOW).moves.filter((move) => move.kind === "stage");
    assert.equal(stages.length, 1);
    assert.equal(finishMove(viewer, stages[0].key, "same_stage", NOW).ok, true);
    assert.equal(movesFor(viewer, NOW).moves.filter((move) => move.kind === "stage").length, 0, "not again this week");
    assert.equal(movesFor(viewer, new Date(NOW.getTime() + 7 * 86_400_000)).moves.filter((move) => move.kind === "stage" && move.key.includes("pat")).length, 1, "back next week");
  });

  it("moves a loan on one stage when the officer says so", () => {
    borrower("pat", "Pat Lee", { crm: { status: "processing", stageUpdatedAt: daysAgo(9) } });
    const move = movesFor(viewer, NOW).moves.find((item) => item.kind === "stage")!;
    assert.equal(finishMove(viewer, move.key, "next_stage", NOW).ok, true);
    assert.equal(readDb().crmLeads[0].status, "underwriting");
  });

  it("pays the same for skipping a draft as for approving it", () => {
    borrower("a", "Ana Diaz", { crm: { followUpOn: "2026-12-23" } });
    borrower("b", "Ben Cho", { crm: { followUpOn: "2026-12-23" } });
    gameFor(viewer, NOW);
    assert.equal(runCerebroDesk(NOW).drafted, 2);
    const [first, second] = readDb().cerebroActions;
    const own = readDb().loanOfficers[0];
    assert.ok(decideQueuedAction({ officer: own, actionId: first.id, decision: "approve", now: NOW }).ok);
    const afterApprove = gameFor(viewer, NOW).pay.gained;
    assert.ok(decideQueuedAction({ officer: own, actionId: second.id, decision: "dismiss", now: NOW }).ok);
    assert.equal(gameFor(viewer, NOW).pay.gained, afterApprove);
    assert.equal(afterApprove, MOVE_POINTS.queue);
  });

  it("puts a move off without paying, and doesn't call that a clear desk", () => {
    borrower("maria", "Maria Lopez");
    gameFor(viewer, NOW);
    const later = finishMove(viewer, "call:maria:new", "not_now", NOW);
    assert.ok(later.ok);
    assert.equal(later.state.pay.gained, 0);
    assert.equal(later.state.snoozed, 1);
    assert.ok(!keys().includes("call:maria:new"));
    assert.ok(movesFor(viewer, new Date(NOW.getTime() + 25 * 3_600_000)).moves.some((move) => move.key === "call:maria:new"));
  });

  it("offers this week's Google post with the officer's own disclosure lines", () => {
    const post = movesFor(viewer, NOW).moves.find((move) => move.kind === "post");
    assert.ok(post?.kind === "post");
    assert.match(post.body, /Dana Reyes, NMLS #445566/);
    assert.match(post.body, /Equal Housing Opportunity/);
    assert.ok(finishMove(viewer, post.key, "posted", NOW).ok);
    assert.ok(!movesFor(viewer, NOW).moves.some((move) => move.kind === "post"));
  });

  it("offers one listing at a time", () => {
    writeDb((db) => {
      db.localListings[0].address = { street: "1 Main St", city: "Visalia", state: "CA", zip: "93291" };
    });
    assert.equal(keys().filter((key) => key.startsWith("listing:")).length, 1);
  });

  it("only writes when there is something new", () => {
    gameFor(viewer, NOW);
    const before = readDb().officerProgress[0].updatedAt;
    gameFor(viewer, new Date(NOW.getTime() + 60_000));
    assert.equal(readDb().officerProgress[0].updatedAt, before);
  });
});

describe("Cerebro's desk work", () => {
  it("writes a due follow-up that always waits for the officer, even in live mode", () => {
    borrower("maria", "Maria Lopez", { crm: { status: "contacted", followUpOn: "2026-12-22" } });
    assert.equal(runCerebroDesk(NOW).drafted, 1);
    assert.equal(runCerebroDesk(NOW).drafted, 0, "not twice");
    const db = readDb();
    const draft = db.cerebroActions[0];
    assert.equal(draft.status, "awaiting_approval");
    assert.equal(draft.holdReason, DUE_DRAFT_NOTE);
    assert.equal(decideDispatch(draft, db.borrowerLeads[0], db.loanOfficers[0], db, NOW).action, "skip");
    assert.ok(!keys().some((key) => key.startsWith("call:")), "one ask per borrower");
  });

  it("sends it once approved, then marks them contacted and sets the next follow-up", async () => {
    borrower("maria", "Maria Lopez", { crm: { followUpOn: "2026-12-23" } });
    runCerebroDesk(NOW);
    assert.ok(decideQueuedAction({ officer: readDb().loanOfficers[0], actionId: readDb().cerebroActions[0].id, decision: "approve", now: NOW }).ok);
    const sent: string[] = [];
    const result = await dispatchCerebroMessages(NOW, async (mail) => {
      sent.push(mail.to as string);
      return { sent: true };
    });
    assert.equal(result.sent, 1);
    assert.deepEqual(sent, ["maria@mail.co"]);
    const done = runCerebroDesk(new Date(NOW.getTime() + 300_000));
    assert.deepEqual(done, { drafted: 0, contacted: 1, rescheduled: 1 });
    const crm = readDb().crmLeads[0];
    assert.equal(crm.status, "contacted");
    assert.equal(crm.stageSetBy, "cerebro");
    assert.equal(crm.followUpOn, "2026-12-30");
    assert.deepEqual(runCerebroDesk(new Date(NOW.getTime() + 600_000)), { drafted: 0, contacted: 0, rescheduled: 0 });
  });

  it("gives the officer a call instead after they skip the draft", () => {
    borrower("maria", "Maria Lopez", { crm: { followUpOn: "2026-12-23" } });
    runCerebroDesk(NOW);
    assert.ok(decideQueuedAction({ officer: readDb().loanOfficers[0], actionId: readDb().cerebroActions[0].id, decision: "dismiss", now: NOW }).ok);
    assert.equal(runCerebroDesk(NOW).drafted, 0);
    assert.ok(keys().includes("call:maria:2026-12-23"));
  });

  it("writes nothing without consent, after an opt-out, in contract, for a test lead or for a state without a license", () => {
    borrower("nora", "Nora King", { crm: { followUpOn: "2026-12-23" }, answers: { contactConsent: false } });
    borrower("pat", "Pat Lee", { crm: { followUpOn: "2026-12-23", status: "processing" } });
    borrower("test", "Test Person", { crm: { followUpOn: "2026-12-23" } });
    borrower("ny", "Nate York", { crm: { followUpOn: "2026-12-23" }, answers: { zip: "10001" } });
    borrower("out", "Olga Out", { crm: { followUpOn: "2026-12-23" } });
    writeDb((db) => {
      db.consents.push({ id: "c1", at: daysAgo(1), borrowerLeadId: "out", channel: "email", granted: false, source: "unsubscribe" } as unknown as (typeof db.consents)[number]);
    });
    assert.equal(runCerebroDesk(NOW).drafted, 0);
  });

  it("still writes the next follow-up after the officer finished a callback or a phone script by hand", () => {
    borrower("maria", "Maria Lopez", { crm: { status: "contacted", followUpOn: "2026-12-23" } });
    const done = { createdAt: daysAgo(9), updatedAt: daysAgo(8), loId: viewer.sub, borrowerLeadId: "maria", status: "approved" as const, approvedAt: daysAgo(8), body: "Hi", source: "officer_chat" as const };
    writeDb((db) => {
      db.cerebroActions.push({ ...done, id: "cba_cb", kind: "callback_request", channel: "phone" }, { ...done, id: "cba_ph", kind: "nudge_draft", channel: "phone" });
    });
    assert.equal(runCerebroDesk(NOW).drafted, 1);
  });

  it("waits while an approved email is still on its way out", () => {
    borrower("maria", "Maria Lopez", { crm: { status: "contacted", followUpOn: "2026-12-23" } });
    writeDb((db) => {
      db.cerebroActions.push({ id: "cba_out", createdAt: daysAgo(1), updatedAt: daysAgo(1), loId: viewer.sub, borrowerLeadId: "maria", kind: "nudge_draft", status: "approved", approvedAt: daysAgo(1), channel: "email", body: "Hi", source: "follow_up_run" });
    });
    assert.equal(runCerebroDesk(NOW).drafted, 0);
  });

  it("keeps a follow-up the officer sets for today after an email that already went out this morning", () => {
    borrower("maria", "Maria Lopez", { crm: { status: "contacted" } });
    const morning = new Date(NOW.getTime() - 2 * 3_600_000).toISOString();
    writeDb((db) => {
      db.cerebroActions.push({ id: "cba_am", createdAt: daysAgo(1), updatedAt: morning, loId: viewer.sub, borrowerLeadId: "maria", kind: "nudge_draft", status: "sent", approvedAt: morning, sentAt: morning, channel: "email", body: "Hi", source: "follow_up_run" });
    });
    assert.ok(updateTrackedBorrower({ userId: viewer.sub, email: viewer.email }, { leadId: "maria", followUpOn: "2026-12-23" }, NOW).ok);
    assert.equal(runCerebroDesk(new Date(NOW.getTime() + 300_000)).rescheduled, 0);
    assert.equal(readDb().crmLeads[0].followUpOn, "2026-12-23");
    writeDb((db) => {
      db.cerebroActions = db.cerebroActions.filter((action) => action.status === "sent");
    });
    assert.ok(keys().includes("call:maria:2026-12-23"), "and it shows on Today");
    // Once they're in touch again, it moves on as usual.
    const later = new Date(NOW.getTime() + 3_600_000);
    writeDb((db) => {
      db.cerebroActions = [{ ...db.cerebroActions[0], sentAt: later.toISOString() }];
    });
    assert.equal(runCerebroDesk(new Date(later.getTime() + 60_000)).rescheduled, 1);
    assert.equal(readDb().crmLeads[0].followUpOn, "2026-12-30");
  });

  it("leaves a stage the officer set back alone", () => {
    borrower("maria", "Maria Lopez", { crm: { status: "new_lead", stageUpdatedAt: daysAgo(0) } });
    writeDb((db) => {
      db.cerebroActions.push({ id: "cba_old", createdAt: daysAgo(3), updatedAt: daysAgo(2), loId: viewer.sub, borrowerLeadId: "maria", kind: "nudge_draft", status: "sent", approvedAt: daysAgo(2), sentAt: daysAgo(2), channel: "email", body: "Hi", source: "follow_up_run" });
    });
    assert.equal(runCerebroDesk(NOW).contacted, 0);
  });
});

describe("telling Cerebro what happened", () => {
  const call = (input: Record<string, unknown>) => ({ toolName: "update_my_borrower", input }) as unknown as AiToolCall;
  const tracker = { userId: viewer.sub, email: viewer.email };

  it("updates the stage, keeps the old note and sets the day", () => {
    borrower("maria", "Maria Lopez", { crm: { officerNote: "Prefers mornings" } });
    const reply = JSON.parse(executeUpdateMyBorrower(call({ borrowerName: "Maria", stage: "application", note: "Sent her the document list", followUp: "Friday" }), tracker, NOW));
    assert.equal(reply.ok, true);
    const crm = readDb().crmLeads[0];
    assert.equal(crm.status, "application");
    assert.equal(crm.officerNote, "Prefers mornings\nSent her the document list");
    assert.equal(crm.followUpOn, "2026-12-25");
  });

  it("asks instead of guessing between two people, and never reaches another officer's borrower", () => {
    borrower("m1", "Maria Lopez");
    borrower("m2", "Maria Chen");
    borrower("m3", "Zed Other", { loId: "acct_other" });
    assert.equal(JSON.parse(executeUpdateMyBorrower(call({ borrowerName: "Maria", stage: "closed" }), tracker, NOW)).error, "more_than_one");
    assert.equal(JSON.parse(executeUpdateMyBorrower(call({ borrowerName: "Zed", stage: "closed" }), tracker, NOW)).error, "not_found");
    assert.ok(readDb().crmLeads.every((crm) => crm.status === "new_lead"));
  });

  it("asks which one even when the second match is past the first 300 borrowers", () => {
    borrower("m1", "Maria Lopez", { createdAt: daysAgo(1) });
    writeDb((db) => {
      const [lead] = db.borrowerLeads;
      for (let i = 0; i < 305; i += 1) db.borrowerLeads.push({ ...lead, id: `x${i}`, createdAt: daysAgo(2), answers: { ...lead.answers, name: `Pat Number${i}` } });
      db.borrowerLeads.push({ ...lead, id: "m2", createdAt: daysAgo(400), answers: { ...lead.answers, name: "Maria Chen" } });
    });
    assert.equal(JSON.parse(executeUpdateMyBorrower(call({ borrowerName: "Maria", stage: "underwriting" }), tracker, NOW)).error, "more_than_one");
    assert.equal(JSON.parse(executeUpdateMyBorrower(call({ borrowerName: "Maria Chen", note: "Called" }), tracker, NOW)).ok, true);
    assert.equal(trackerViewFor(tracker, NOW).borrowers.length, 300, "the page itself still shows 300");
  });

  it("reads spoken days from the officer's own today", () => {
    assert.equal(followUpDay("tomorrow", "2026-12-23"), "2026-12-24");
    assert.equal(followUpDay("on wednesday", "2026-12-23"), "2026-12-30");
    assert.equal(followUpDay("in 2 weeks", "2026-12-23"), "2027-01-06");
    assert.equal(followUpDay("none", "2026-12-23"), "");
    assert.equal(followUpDay("2026-01-01", "2026-12-23"), undefined);
    assert.equal(followUpDay("whenever", "2026-12-23"), undefined);
  });
});
