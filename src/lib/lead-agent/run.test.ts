import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-lead-run-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { decideDispatch, SELF_SEND_SINCE } from "../cerebro-dispatch";
import { queueViewFor } from "../cerebro-queue";
import { exportPrivacyData } from "../privacy-requests";
import { readDb, writeDb } from "../db";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, LoanOfficerRecord, RevenueSubscriptionRecord } from "../types";
import { leadAgentEnabled, leadRunsViewFor, MAX_DRAFTS_PER_DAY, planLeadRun, runDueLeadRuns, runLeadAgentForOfficer } from "./run";
import { actionRecord, appointmentRecord, chatRecord, crmRecord, DAY_MS, daysAgo, leadRecord, message } from "./test-fixtures";

// 8:00 AM Pacific on 16 Dec 2026, inside the morning window.
const NOW = new Date("2026-12-16T16:00:00Z");
const ago = (days: number) => daysAgo(days, NOW);

function officer(overrides: Partial<LoanOfficerRecord> = {}): LoanOfficerRecord {
  return {
    id: "lo_1",
    name: "Dana Reyes",
    email: "dana@valleyhomeloans.com",
    specialties: ["FHA"],
    weeklyWindows: [],
    calendarTimeZone: "America/Los_Angeles",
    nmlsId: "445566",
    licenses: [{ state: "CA", type: "mlo" }],
    ...overrides,
  } as LoanOfficerRecord;
}

function subscription(loId: string): RevenueSubscriptionRecord {
  return { id: `sub_${loId}`, createdAt: ago(60), startedAt: ago(60), tier: "starter" as never, status: "active", source: "stripe_webhook", ownerLoId: loId, claimedZips: ["93291"] };
}

/** A fresh, contactable lead who asked for a prequalification yesterday. */
function hotLead(id: string, overrides: Partial<BorrowerLeadRecord> = {}, answers: Partial<BorrowerLeadRecord["answers"]> = {}): BorrowerLeadRecord {
  return leadRecord(id, { createdAt: ago(2), prequalRequest: { requestedAt: ago(1) }, ...overrides }, { name: `${id} Buyer`, email: `${id}@borrowermail.com`, zip: "93291", ...answers });
}

interface Seed {
  leads: BorrowerLeadRecord[];
  officers?: LoanOfficerRecord[];
  paid?: string[];
  mutate?: (db: ReturnType<typeof readDb>) => void;
}

function seed(input: Seed) {
  writeDb((db) => {
    db.loanOfficers = (input.officers ?? [officer()]).map((item) => ({ ...item }));
    db.revenueSubscriptions = (input.paid ?? ["lo_1"]).map(subscription);
    db.borrowerLeads = input.leads;
    db.crmLeads = input.leads.map((lead) => crmRecord(lead.id, { assignedLoId: lead.assignedLoId }));
    db.chatSessions = [];
    db.appointments = [];
    db.cerebroActions = [];
    db.followUps = [];
    db.consents = [];
    db.leadAgentRuns = [];
    input.mutate?.(db);
  });
}

const drafts = () => readDb().cerebroActions.filter((item) => item.kind === "lead_pick_draft");
const run = (trigger: "daily" | "chat" = "daily", now = NOW) => runLeadAgentForOfficer("lo_1", now, trigger);
const pickOf = (leadId: string) => readDb().leadAgentRuns.at(-1)?.picks.find((pick) => pick.leadId === leadId);

describe("the daily lead run", () => {
  beforeEach(() => {
    process.env.CEREBRO_LEAD_AGENT_ENABLED = "true";
    seed({ leads: [] });
  });
  after(() => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  it("is off unless the setting is exactly true", () => {
    assert.equal(leadAgentEnabled({} as NodeJS.ProcessEnv), false);
    assert.equal(leadAgentEnabled({ CEREBRO_LEAD_AGENT_ENABLED: "1" } as unknown as NodeJS.ProcessEnv), false);
    assert.equal(leadAgentEnabled({ CEREBRO_LEAD_AGENT_ENABLED: " TRUE " } as unknown as NodeJS.ProcessEnv), true);
  });

  it("does nothing at all while the setting is off", () => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    seed({ leads: [hotLead("a")] });
    assert.equal(runDueLeadRuns(NOW), 0);
    assert.equal(run(), undefined);
    assert.deepEqual(drafts(), []);
    assert.deepEqual(readDb().leadAgentRuns, []);
  });

  it("picks a lead with a fresh signal, says why, and queues one draft waiting for approval", () => {
    seed({ leads: [hotLead("a")] });
    const record = run();
    assert.equal(record?.picks.length, 1);
    const pick = record!.picks[0];
    assert.equal(pick.signal, "asked_for_prequal");
    assert.match(pick.reason, /^Asked for a prequalification 1 day ago\. Readiness \d+ \(rule-based score\)\.$/);
    assert.equal(pick.nextStep, "draft");
    assert.equal(record?.scoreKind, "rule_based");
    assert.equal(record?.leadsLooked, 1);
    assert.equal(record?.draftsQueued, 1);
    const [draft] = drafts();
    assert.equal(draft.id, pick.actionId);
    assert.equal(draft.status, "awaiting_approval");
    assert.equal(draft.channel, "email");
    assert.equal(draft.loId, "lo_1");
    assert.match(draft.pickReason ?? "", /^Asked for a prequalification/);
    assert.equal(draft.holdReason, undefined);
    assert.match(draft.body, /^Hi a,/);
  });

  it("a lead pick written before automatic sending waits for the officer; a new one goes out on its own", () => {
    seed({ leads: [hotLead("a")] });
    run();
    const db = readDb();
    const lead = db.borrowerLeads[0];
    const live = officer({ cerebroReplyMode: "live" });
    const noon = new Date("2026-12-21T20:00:00Z");
    const old: CerebroQueuedActionRecord = { ...drafts()[0], createdAt: "2026-12-16T20:00:00Z", holdReason: undefined };
    assert.deepEqual(decideDispatch(old, lead, live, db, noon), { action: "skip" });
    const approved: CerebroQueuedActionRecord = { ...old, status: "approved", approvedAt: noon.toISOString() };
    assert.equal(decideDispatch(approved, lead, live, db, noon).action, "send");
    const fresh: CerebroQueuedActionRecord = { ...old, createdAt: SELF_SEND_SINCE };
    assert.equal(decideDispatch(fresh, lead, live, db, noon).action, "send");
    assert.deepEqual(decideDispatch(fresh, lead, officer({ cerebroReplyMode: "approve" }), db, noon), { action: "skip" });
  });

  it("writes drafts that quote no rate, payment or figure and pass the advertising check", () => {
    const leads = [
      hotLead("prequal"),
      leadRecord("rates", { createdAt: ago(2), rateAlerts: { channel: "email", optedInAt: ago(1) } }, { email: "r@borrowermail.com" }),
      leadRecord("quiet", { createdAt: ago(9) }, { email: "q@borrowermail.com" }),
      leadRecord("plain", { createdAt: ago(1) }, { email: "p@borrowermail.com" }),
    ];
    seed({ leads });
    run();
    assert.equal(drafts().length, 4);
    for (const draft of drafts()) assert.doesNotMatch(`${draft.subject}\n${draft.body}`, /\d|%|\$/);
  });

  it("ranks fresh signals ahead of score alone and keeps five", () => {
    const strong = Array.from({ length: 5 }, (_, i) => leadRecord(`s${i}`, { createdAt: ago(1) }, { email: `s${i}@borrowermail.com`, estimatedCreditBand: "740-850", estimatedDownPaymentUsd: 20000 }));
    const weakButFresh = leadRecord("fresh", { createdAt: ago(5), prequalRequest: { requestedAt: ago(1) } }, { email: "f@borrowermail.com", timeline: undefined, phone: undefined });
    seed({ leads: [...strong, weakButFresh] });
    const record = run();
    assert.equal(record?.picks.length, 5);
    assert.equal(record?.picks[0].leadId, "fresh");
    assert.equal(record?.leadsLooked, 6);
  });

  it("leaves out cold leads with no signal, test leads, the officer's own try-outs and loans in contract or lost", () => {
    seed({
      leads: [
        leadRecord("cold", { createdAt: ago(40) }, { timeline: undefined, phone: undefined, email: undefined, contactConsent: false }),
        hotLead("test", {}, { name: "Test Borrower" }),
        hotLead("self", {}, { email: "dana@valleyhomeloans.com" }),
        hotLead("contract"),
        hotLead("lost"),
        hotLead("other", { assignedLoId: "lo_2" }),
      ],
      mutate: (db) => {
        db.crmLeads.find((crm) => crm.borrowerLeadId === "contract")!.status = "underwriting";
        db.crmLeads.find((crm) => crm.borrowerLeadId === "lost")!.status = "lost";
      },
    });
    const record = run();
    assert.deepEqual(record?.picks, []);
    assert.deepEqual(drafts(), []);
  });

  it("lists a pick without a draft when no message is allowed", () => {
    seed({
      leads: [hotLead("noconsent", {}, { contactConsent: false }), hotLead("optout"), hotLead("noemail", {}, { email: undefined })],
      mutate: (db) => {
        db.consents.push({ id: "c1", borrowerLeadId: "optout", channel: "email", granted: false, at: ago(0.5), source: "unsubscribe_link" });
      },
    });
    run();
    assert.deepEqual(drafts(), []);
    assert.deepEqual([pickOf("noconsent")?.nextStep, pickOf("noconsent")?.note], ["none", "Nothing to send: no consent on file."]);
    assert.deepEqual([pickOf("optout")?.nextStep, pickOf("optout")?.note], ["none", "Nothing to send: they opted out."]);
    assert.deepEqual([pickOf("noemail")?.nextStep, pickOf("noemail")?.note], ["call", "Call them: no email address on file."]);
  });

  it("does not draft for a borrower who already has follow-ups in hand", () => {
    const followUp = (extra: object) => ({ id: "fu", borrowerLeadId: "busy", plan: "day_1_educational_email", channel: "email", recipient: "x@borrowermail.com", bodySummary: "", createdAt: ago(3), ...extra }) as never;
    const cases: Record<string, (db: ReturnType<typeof readDb>) => void> = {
      "a draft waiting": (db) => db.cerebroActions.push(actionRecord("busy", { createdAt: ago(1) })),
      "approved, not sent yet": (db) => db.cerebroActions.push(actionRecord("busy", { status: "approved", approvedAt: ago(0.1), createdAt: ago(1) })),
      "on hold": (db) => db.cerebroActions.push(actionRecord("busy", { status: "held", createdAt: ago(1) })),
      "emailed this week": (db) => db.cerebroActions.push(actionRecord("busy", { status: "sent", sentAt: ago(6), createdAt: ago(6) })),
      "journey email sent this week": (db) => db.followUps.push(followUp({ status: "sent", scheduledAt: ago(2), sentAt: ago(2) })),
      "journey email due this week": (db) => db.followUps.push(followUp({ status: "pending", scheduledAt: new Date(NOW.getTime() + 3 * DAY_MS).toISOString() })),
      "an earlier pick was dismissed": (db) => db.cerebroActions.push(actionRecord("busy", { kind: "lead_pick_draft", status: "dismissed", createdAt: ago(5) })),
    };
    for (const [name, mutate] of Object.entries(cases)) {
      seed({ leads: [hotLead("busy"), hotLead("clear")], mutate: (db) => { mutate(db); db.cerebroActions.push(actionRecord("clear", { id: "old", status: "sent", sentAt: ago(8), createdAt: ago(8) })); } });
      run("chat");
      assert.deepEqual(drafts().filter((item) => item.status === "awaiting_approval" && item.createdAt === NOW.toISOString()).map((item) => item.borrowerLeadId), ["clear"], name);
      assert.equal(pickOf("busy")?.nextStep, "none", name);
      assert.match(pickOf("busy")?.note ?? "", /^Follow-ups already scheduled: /, name);
    }
  });

  it("never queues more than five lead drafts for an officer in one day, across runs", () => {
    seed({
      leads: Array.from({ length: 5 }, (_, i) => hotLead(`n${i}`)),
      mutate: (db) => {
        for (let i = 0; i < 3; i += 1) db.cerebroActions.push(actionRecord(`earlier${i}`, { id: `e${i}`, kind: "lead_pick_draft", createdAt: new Date(NOW.getTime() - 3600_000).toISOString() }));
      },
    });
    const record = run("chat");
    assert.equal(MAX_DRAFTS_PER_DAY, 5);
    assert.equal(record?.draftsQueued, 2);
    assert.equal(drafts().length, 5);
    assert.equal(record?.picks.filter((pick) => pick.note === "Call them: today's five drafts are already written.").length, 3);
  });

  it("runs once a day per officer however many timers call it", () => {
    seed({ leads: [hotLead("a")] });
    assert.equal(runDueLeadRuns(NOW), 1);
    assert.equal(runDueLeadRuns(new Date(NOW.getTime() + 5 * 60_000)), 0);
    assert.equal(run(), undefined);
    assert.equal(readDb().leadAgentRuns.length, 1);
    assert.equal(drafts().length, 1);
    assert.equal(runDueLeadRuns(new Date(NOW.getTime() + DAY_MS)), 1);
  });

  it("runs only in the morning window, only for paid officers, never for a demo officer", () => {
    const leads = [hotLead("a"), hotLead("b", { assignedLoId: "lo_free" }), hotLead("c", { assignedLoId: "lo_demo" })];
    const officers = [officer(), officer({ id: "lo_free", email: "free@valleyhomeloans.com" }), officer({ id: "lo_demo", email: "demo@loanapilot.ai" })];
    seed({ leads, officers, paid: ["lo_1", "lo_demo"] });
    assert.equal(runDueLeadRuns(new Date("2026-12-16T14:00:00Z")), 0); // 6 AM Pacific
    assert.equal(runDueLeadRuns(new Date("2026-12-16T19:30:00Z")), 0); // 11:30 AM Pacific
    assert.equal(runDueLeadRuns(NOW), 1);
    assert.deepEqual(readDb().leadAgentRuns.map((item) => item.officerId), ["lo_1"]);
  });

  it("points a past client's milestone at the check-in draft, or says to call", () => {
    const closedAt = "2026-06-10T18:00:00.000Z";
    seed({
      leads: [leadRecord("withdraft", { createdAt: ago(300) }), leadRecord("nodraft", { createdAt: ago(300) })],
      mutate: (db) => {
        for (const crm of db.crmLeads) Object.assign(crm, { status: "closed", stageUpdatedAt: closedAt });
        db.cerebroActions.push(actionRecord("withdraft", { id: "ci", kind: "past_client_checkin_draft", checkInMilestone: "6mo" }));
      },
    });
    run();
    assert.deepEqual(drafts(), []);
    assert.match(pickOf("withdraft")?.reason ?? "", /^Loan closed about six months ago\./);
    assert.deepEqual([pickOf("withdraft")?.nextStep, pickOf("withdraft")?.actionId], ["none", "ci"]);
    assert.equal(pickOf("withdraft")?.note, "A check-in email is waiting for your approval.");
    assert.deepEqual([pickOf("nodraft")?.nextStep, pickOf("nodraft")?.note], ["call", "Call them: no check-in email was drafted."]);
  });

  it("keeps going when one lead's record is broken", () => {
    seed({ leads: [{ ...hotLead("broken"), answers: null as never }, hotLead("fine")] });
    const record = run();
    assert.deepEqual(record?.picks.map((pick) => pick.leadId), ["fine"]);
  });

  it("stores lead ids and reasons but no name, email, phone or ZIP code in the run record", () => {
    seed({ leads: [hotLead("a", {}, { name: "Zelda Quartermain", phone: "5595550199" })] });
    run();
    const text = JSON.stringify(readDb().leadAgentRuns);
    for (const secret of ["Zelda", "Quartermain", "borrowermail", "5595550199", "93291"]) assert.ok(!text.includes(secret), secret);
  });

  it("keeps the run record through a restart and keeps at most 60 per officer", () => {
    seed({ leads: [hotLead("a")] });
    for (let i = 0; i < 62; i += 1) run("chat", new Date(NOW.getTime() + i * 60_000));
    // Another process rewriting the file makes this one load it again, through the same path a restart takes.
    const file = path.join(dataDir, "store.json");
    fs.writeFileSync(file, `${fs.readFileSync(file, "utf8")}\n`);
    const runs = readDb().leadAgentRuns;
    assert.equal(runs.length, 60);
    assert.equal(runs.at(-1)?.officerId, "lo_1");
  });

  it("plans without writing anything", () => {
    seed({ leads: [hotLead("a")] });
    const plan = planLeadRun(readDb(), officer(), NOW);
    assert.equal(plan.picks[0].leadId, "a");
    assert.deepEqual(drafts(), []);
  });

  it("uses the chat and a booked call in the score, the same as the borrower list", () => {
    const chat = chatRecord("a", [message("user", ago(1)), message("user", ago(1.1)), message("user", ago(1.2))]);
    seed({ leads: [hotLead("a")], mutate: (db) => { db.chatSessions.push(chat); db.appointments.push(appointmentRecord("a", { start: new Date(NOW.getTime() + DAY_MS).toISOString(), createdAt: ago(1) })); } });
    const withBoth = run("chat")!.picks[0].score;
    seed({ leads: [hotLead("a")] });
    assert.ok(withBoth > run("chat")!.picks[0].score);
  });
});

describe("the lead run over time", () => {
  beforeEach(() => {
    process.env.CEREBRO_LEAD_AGENT_ENABLED = "true";
    seed({ leads: [] });
  });
  after(() => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
  });
  const status = (id: string) => readDb().cerebroActions.find((item) => item.id === id)?.status;
  const pick = (id: string, extra: Partial<CerebroQueuedActionRecord> = {}) => actionRecord(id, { id: `p_${id}`, kind: "lead_pick_draft", createdAt: ago(1), ...extra });

  it("withdraws a lead draft nobody approved in a week, or whose borrower has moved on", () => {
    seed({
      leads: [hotLead("old"), hotLead("lost"), hotLead("contract"), hotLead("fresh")],
      mutate: (db) => {
        db.crmLeads.find((crm) => crm.borrowerLeadId === "lost")!.status = "lost";
        db.crmLeads.find((crm) => crm.borrowerLeadId === "contract")!.status = "processing";
        db.cerebroActions.push(pick("old", { createdAt: ago(8) }), pick("lost"), pick("contract"), pick("fresh"));
      },
    });
    run("chat");
    assert.deepEqual([status("p_old"), status("p_lost"), status("p_contract"), status("p_fresh")], ["dismissed", "dismissed", "dismissed", "awaiting_approval"]);
  });

  it("does not send an approved lead draft once the loan has moved past the early stages or a call was booked since", () => {
    seed({ leads: [hotLead("a")] });
    run("chat");
    const noon = new Date("2026-12-16T20:00:00Z");
    const approved: CerebroQueuedActionRecord = { ...drafts()[0], status: "approved", approvedAt: noon.toISOString() };
    writeDb((db) => {
      db.crmLeads[0].status = "application";
    });
    let db = readDb();
    assert.equal(decideDispatch(approved, db.borrowerLeads[0], officer(), db, noon).action, "needs_officer");
    writeDb((store) => {
      store.crmLeads[0].status = "contacted";
      store.appointments.push(appointmentRecord("a", { start: new Date(noon.getTime() + DAY_MS).toISOString(), end: new Date(noon.getTime() + DAY_MS + 1800_000).toISOString(), createdAt: new Date(noon.getTime() - 60_000).toISOString() }));
    });
    db = readDb();
    assert.deepEqual(decideDispatch(approved, db.borrowerLeads[0], officer(), db, noon), { action: "needs_officer", reason: "Needs your OK: the borrower booked a call after this was written." });
  });

  it("writes nothing for a borrower with a call ahead or just held", () => {
    seed({
      leads: [leadRecord("ahead", { createdAt: ago(6) }, { email: "a@borrowermail.com" }), leadRecord("held", { createdAt: ago(6) }, { email: "h@borrowermail.com" })],
      mutate: (db) => {
        db.appointments.push(
          appointmentRecord("ahead", { start: new Date(NOW.getTime() + 5 * DAY_MS).toISOString(), createdAt: ago(5) }),
          appointmentRecord("held", { start: ago(0.5), end: ago(0.5), createdAt: ago(5) }),
        );
      },
    });
    run("chat");
    assert.deepEqual(drafts(), []);
    assert.equal(pickOf("ahead")?.note, "A call is booked: nothing to send.");
    assert.equal(pickOf("held")?.note, "A call was just held: nothing to send.");
  });

  it("drafts for one borrower at most twice, ever", () => {
    seed({
      leads: [hotLead("a")],
      mutate: (db) => db.cerebroActions.push(pick("a", { id: "one", status: "sent", sentAt: ago(20), createdAt: ago(20) }), pick("a", { id: "two", status: "dismissed", createdAt: ago(10) })),
    });
    run("chat");
    assert.deepEqual(drafts().filter((item) => item.createdAt === NOW.toISOString()), []);
    assert.deepEqual([pickOf("a")?.nextStep, pickOf("a")?.note], ["none", "Nothing more to send: Cerebro has already drafted for them twice."]);
  });

  it("stops picking a borrower on score alone once the lead is more than 30 days old", () => {
    const strong = { email: "s@borrowermail.com", estimatedCreditBand: "740-850", estimatedDownPaymentUsd: 20000, purchaseRefiIntent: "purchase" as const };
    seed({ leads: [leadRecord("recent", { createdAt: ago(20) }, strong), leadRecord("stale", { createdAt: ago(40) }, strong)] });
    const plan = planLeadRun(readDb(), officer(), NOW);
    assert.deepEqual(plan.picks.map((item) => item.leadId), ["recent"]);
  });

  it("gives the five places to borrowers the officer can act on before ones already in hand", () => {
    seed({
      leads: [...Array.from({ length: 5 }, (_, i) => hotLead(`busy${i}`)), leadRecord("clear", { createdAt: ago(1) }, { email: "c@borrowermail.com" })],
      mutate: (db) => {
        for (let i = 0; i < 5; i += 1) db.cerebroActions.push(actionRecord(`busy${i}`, { id: `w${i}`, createdAt: ago(1) }));
      },
    });
    const record = run("chat")!;
    assert.equal(record.picks[0].leadId, "clear");
    assert.equal(record.picks[0].nextStep, "draft");
    assert.equal(record.picks.length, 5);
  });

  it("is not blocked by an old handled request, another officer's item or a stale journey job", () => {
    const cases: Record<string, (db: ReturnType<typeof readDb>) => void> = {
      "a callback approved two months ago": (db) => db.cerebroActions.push(actionRecord("a", { kind: "callback_request", channel: "phone", status: "approved", approvedAt: ago(60), createdAt: ago(60) })),
      "a request left waiting for a month": (db) => db.cerebroActions.push(actionRecord("a", { kind: "prequal_request", status: "awaiting_approval", createdAt: ago(30) })),
      "another officer's waiting item": (db) => db.cerebroActions.push(actionRecord("a", { loId: "lo_before", createdAt: ago(1) })),
      "a journey job stuck pending for months": (db) => db.followUps.push({ id: "fu", borrowerLeadId: "a", plan: "day_1_educational_email", channel: "email", recipient: "x@borrowermail.com", bodySummary: "", createdAt: ago(91), status: "pending", scheduledAt: ago(90) } as never),
    };
    for (const [name, mutate] of Object.entries(cases)) {
      seed({ leads: [hotLead("a")], mutate });
      assert.equal(run("chat")?.draftsQueued, 1, name);
    }
  });

  it("still holds back for a request that came in this week", () => {
    seed({ leads: [hotLead("a")], mutate: (db) => db.cerebroActions.push(actionRecord("a", { kind: "callback_request", channel: "phone", createdAt: ago(1) })) });
    assert.equal(run("chat")?.draftsQueued, 0);
    assert.equal(pickOf("a")?.note, "Follow-ups already scheduled: something for them is already waiting for you.");
  });

  it("does not draft what could not be sent: no NMLS ID, or a state the officer has not listed", () => {
    seed({ leads: [hotLead("a")], officers: [officer({ nmlsId: undefined })] });
    run("chat");
    assert.deepEqual(drafts(), []);
    assert.deepEqual([pickOf("a")?.nextStep, pickOf("a")?.note], ["call", "Call them: Add your NMLS ID to your profile first; every mortgage message must show it."]);
    seed({ leads: [hotLead("ny", {}, { zip: "10001" })] });
    run("chat");
    assert.deepEqual(drafts(), []);
    assert.match(pickOf("ny")?.note ?? "", /^Call them: You haven't listed a license in NY/);
  });

  it("does not rewrite the store on later ticks once today's run is done", () => {
    seed({ leads: [hotLead("a")] });
    assert.equal(runDueLeadRuns(NOW), 1);
    const file = path.join(dataDir, "store.json");
    const before = fs.statSync(file, { bigint: true }).mtimeNs;
    assert.equal(runDueLeadRuns(new Date(NOW.getTime() + 5 * 60_000)), 0);
    assert.equal(fs.statSync(file, { bigint: true }).mtimeNs, before);
  });

  it("shows the reason as a note on the approvals page, not as a problem to fix", () => {
    seed({ leads: [hotLead("a")] });
    run("chat");
    const [item] = queueViewFor(officer(), NOW).waiting;
    assert.match(item.pickReason ?? "", /^Asked for a prequalification/);
    assert.equal(item.needsYou, undefined);
  });

  it("includes a borrower's picks in a copy of their data", () => {
    seed({ leads: [hotLead("a")] });
    run("chat");
    const copy = exportPrivacyData({ email: "a@borrowermail.com" });
    assert.equal(copy.leadAgentPicks.length, 1);
    assert.match(copy.leadAgentPicks[0].reason, /^Asked for a prequalification/);
  });
});

describe("lead runs on the Activity page", () => {
  beforeEach(() => {
    process.env.CEREBRO_LEAD_AGENT_ENABLED = "true";
    seed({ leads: [hotLead("a", {}, { name: "Zelda Quartermain" }), hotLead("gone")] });
  });
  after(() => {
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
  });

  it("lists runs newest first with first names, reasons and next steps", () => {
    run("chat");
    run("chat", new Date(NOW.getTime() + 60_000));
    writeDb((db) => {
      db.borrowerLeads = db.borrowerLeads.filter((lead) => lead.id !== "gone");
    });
    const view = leadRunsViewFor(readDb(), officer(), 20);
    assert.equal(view.length, 2);
    assert.ok(view[0].createdAt > view[1].createdAt);
    assert.equal(view[1].summary, "2 picks, 2 drafts for your approval, from 2 borrowers (rule-based score)");
    assert.equal(view[0].summary, "2 picks, no new drafts, from 2 borrowers (rule-based score)");
    const zelda = view[1].picks.find((pick) => pick.borrower === "Zelda")!;
    assert.match(zelda.reason, /^Asked for a prequalification/);
    assert.equal(zelda.note, "An email draft is waiting for your approval.");
    assert.ok(view[1].picks.some((pick) => pick.borrower === "A borrower"));
    assert.ok(!JSON.stringify(view).includes("Quartermain"));
  });

  it("shows nothing while the setting is off, and nothing from another officer", () => {
    run("chat");
    assert.deepEqual(leadRunsViewFor(readDb(), officer({ id: "lo_other" }), 20), []);
    delete process.env.CEREBRO_LEAD_AGENT_ENABLED;
    assert.deepEqual(leadRunsViewFor(readDb(), officer(), 20), []);
  });
});
