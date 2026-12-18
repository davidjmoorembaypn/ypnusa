import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-lead-chat-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { executeMloTool, MLO_TOOL_NAMES, MLO_TOOLS } from "../ai/cerebro-tools";
import { readDb, writeDb } from "../db";
import type { LoanOfficerRecord } from "../types";
import { leadsAnswerFor } from "./chat";
import { crmRecord, daysAgo, leadRecord } from "./test-fixtures";

// 1:00 PM Pacific on 16 Dec 2026: after the morning window, so only "run now" makes a run.
const NOW = new Date("2026-12-16T21:00:00Z");

const dana = { id: "lo_1", name: "Dana Reyes", email: "dana@valleyhomeloans.com", specialties: ["FHA"], weeklyWindows: [], calendarTimeZone: "America/Los_Angeles", nmlsId: "445566", licenses: [{ state: "CA", type: "mlo" }] } as unknown as LoanOfficerRecord;
const other = { ...dana, id: "lo_2", email: "other@valleyhomeloans.com" };

/**
 * Dates the records back from `from`. Tests that pass NOW to the code under test keep the default.
 * Tests that go through a chat tool can't pass a time, so the tool reads the real clock: those
 * seed from the real clock too, or they would start failing a few days after 16 Dec 2026.
 */
function seed(from: Date = NOW) {
  const ago = (days: number) => daysAgo(days, from);
  writeDb((db) => {
    db.loanOfficers = [{ ...dana }, { ...other }];
    db.revenueSubscriptions = ["lo_1", "lo_2"].map((id) => ({ id: `sub_${id}`, createdAt: ago(60), startedAt: ago(60), tier: "starter" as never, status: "active", source: "stripe_webhook", ownerLoId: id, claimedZips: [] }));
    db.borrowerLeads = [
      leadRecord("mine", { createdAt: ago(2), prequalRequest: { requestedAt: ago(1) } }, { name: "Morgan Quartermain", email: "morgan@borrowermail.com", zip: "93291" }),
      leadRecord("theirs", { createdAt: ago(2), assignedLoId: "lo_2", prequalRequest: { requestedAt: ago(1) } }, { name: "Riley Stone", email: "riley@borrowermail.com", zip: "93291" }),
    ];
    db.crmLeads = db.borrowerLeads.map((lead) => crmRecord(lead.id, { assignedLoId: lead.assignedLoId }));
    db.cerebroActions = [];
    db.followUps = [];
    db.appointments = [];
    db.chatSessions = [];
    db.consents = [];
    db.leadAgentRuns = [];
  });
}

const paid = { userEmail: "dana@valleyhomeloans.com", userId: "lo_1", paidPlan: true };
const call = async (toolName: string, ctx: object = paid) => JSON.parse(await executeMloTool({ id: "t", toolName, input: {} } as never, ctx as never));

describe("asking Cerebro who to contact", () => {
  beforeEach(() => {
    process.env.CEREBRO_LEAD_AGENT_ENABLED = "true";
    seed();
  });
  after(() => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("offers the three tools to the officer chat", () => {
    for (const name of ["todays_leads", "work_my_leads", "my_results"]) {
      assert.ok(MLO_TOOL_NAMES.has(name), name);
      assert.ok(MLO_TOOLS.some((tool) => tool.name === name), name);
    }
  });

  it("says plainly when the feature is not switched on, and runs nothing", async () => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    assert.equal((await call("todays_leads")).error, "not_switched_on");
    assert.equal((await call("work_my_leads")).error, "not_switched_on");
    assert.equal((await call("todays_leads", { ...paid, paidPlan: false })).error, "not_switched_on", "no upgrade pitch for a feature nobody has yet");
    assert.deepEqual(readDb().leadAgentRuns, []);
  });

  it("is part of a paid plan", async () => {
    const free = { ...paid, paidPlan: false };
    assert.equal((await call("todays_leads", free)).error, "upgrade_required");
    assert.equal((await call("work_my_leads", free)).error, "upgrade_required");
    assert.deepEqual(readDb().leadAgentRuns, []);
  });

  it("todays_leads does not start a run; it offers one when there is none yet", async () => {
    const answer = await call("todays_leads");
    assert.deepEqual(answer.picks, []);
    assert.match(answer.note, /work_my_leads/);
    assert.deepEqual(readDb().leadAgentRuns, []);
  });

  it("work_my_leads runs now for this officer only and returns picks by first name with the reason and next step", async () => {
    seed(new Date());
    const answer = await call("work_my_leads");
    assert.equal(answer.ranNow, true);
    assert.equal(answer.score, "rule-based score");
    assert.equal(answer.picks.length, 1);
    assert.equal(answer.picks[0].borrower, "Morgan");
    assert.match(answer.picks[0].reason, /^Asked for a prequalification/);
    assert.equal(answer.picks[0].nextStep, "An email draft is waiting for your approval.");
    assert.ok(answer.picks[0].draftId);
    assert.equal(answer.draftsWaiting, 1);
    const text = JSON.stringify(answer);
    for (const secret of ["Quartermain", "borrowermail", "Riley", "theirs"]) assert.ok(!text.includes(secret), secret);
    assert.deepEqual(readDb().leadAgentRuns.map((run) => [run.officerId, run.trigger]), [["lo_1", "chat"]]);
    assert.deepEqual((await call("todays_leads")).picks.map((pick: { borrower: string }) => pick.borrower), ["Morgan"]);
  });

  it("runs at most once an hour", () => {
    const first = leadsAnswerFor(dana, NOW, true) as { ranNow: boolean };
    const again = leadsAnswerFor(dana, new Date(NOW.getTime() + 59 * 60_000), true) as { ranNow: boolean; note: string; picks: unknown[] };
    assert.deepEqual([first.ranNow, again.ranNow], [true, false]);
    assert.match(again.note, /already ran in the last hour/i);
    assert.equal(again.picks.length, 1);
    assert.equal(readDb().leadAgentRuns.length, 1);
    const later = leadsAnswerFor(dana, new Date(NOW.getTime() + 61 * 60_000), true) as { ranNow: boolean; picks: Array<{ draftId?: string }> };
    assert.equal(later.ranNow, true);
    assert.ok(later.picks[0].draftId, "the draft still waiting can be approved from the newer list");
    assert.equal(readDb().cerebroActions.filter((item) => item.kind === "lead_pick_draft").length, 1, "still one draft for that borrower");
  });

  it("counts the morning run toward the hour, and a run just before midnight too", () => {
    writeDb((db) => {
      db.leadAgentRuns.push({ id: "m", officerId: "lo_1", ranOn: "2026-12-16", createdAt: new Date(NOW.getTime() - 5 * 60_000).toISOString(), trigger: "daily", scoreKind: "rule_based", leadsLooked: 1, draftsQueued: 0, picks: [] });
    });
    assert.equal((leadsAnswerFor(dana, NOW, true) as { ranNow: boolean }).ranNow, false);
    writeDb((db) => {
      db.leadAgentRuns = [{ id: "n", officerId: "lo_1", ranOn: "2026-12-16", createdAt: "2026-12-17T07:30:00Z", trigger: "chat", scoreKind: "rule_based", leadsLooked: 1, draftsQueued: 0, picks: [] }];
    });
    assert.equal((leadsAnswerFor(dana, new Date("2026-12-17T08:10:00Z"), true) as { ranNow: boolean }).ranNow, false);
    assert.equal(readDb().leadAgentRuns.length, 1);
  });

  it("my_results adds up the officer's own last 30 days", async () => {
    seed(new Date());
    await call("work_my_leads");
    const answer = await call("my_results");
    assert.equal(answer.days, 30);
    assert.equal(answer.newBorrowers, 1);
    assert.ok(answer.lines.includes("Cerebro has 1 draft waiting for your approval"));
    assert.match(answer.howToReply, /counts/i);
  });

  it("answers no_officer_profile for an account with no officer record", async () => {
    assert.equal((await call("work_my_leads", { userEmail: "nobody@valleyhomeloans.com", paidPlan: true })).error, "no_officer_profile");
  });
});
