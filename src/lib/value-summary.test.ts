import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-value-summary-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;

import { readDb, writeDb } from "./db";
import { actionRecord, appointmentRecord, crmRecord, DAY_MS, daysAgo, leadRecord } from "./lead-agent/test-fixtures";
import type { LoanOfficerRecord } from "./types";
import { buildValueSummary, renderValueSummary, sendDueValueSummaries, valueSummaryIsEmpty, valueSummaryLines } from "./value-summary";

// 8:00 AM Pacific on Friday 1 January 2027.
const NOW = new Date("2027-01-01T16:00:00Z");
const ago = (days: number) => daysAgo(days, NOW);
const MINUTE = 60_000;

const dana = { id: "lo_1", name: "Dana Reyes", email: "dana@valleyhomeloans.com", specialties: ["FHA"], weeklyWindows: [], calendarTimeZone: "America/Los_Angeles" } as unknown as LoanOfficerRecord;

function seed(officers: LoanOfficerRecord[] = [dana]) {
  writeDb((db) => {
    db.loanOfficers = officers.map((officer) => ({ ...officer }));
    db.revenueSubscriptions = officers.filter((officer) => officer.id !== "lo_free").map((officer) => ({ id: `sub_${officer.id}`, createdAt: ago(60), startedAt: ago(60), tier: "starter" as never, status: "active" as const, source: "stripe_webhook" as const, ownerLoId: officer.id, claimedZips: [] }));
    db.borrowerLeads = [
      leadRecord("new1", { createdAt: ago(10) }, { name: "Morgan Quartermain", email: "morgan@borrowermail.com" }),
      leadRecord("new2", { createdAt: ago(3) }, { name: "Riley Stone", email: "riley@borrowermail.com" }),
      leadRecord("old", { createdAt: ago(200) }),
      leadRecord("test", { createdAt: ago(2) }, { name: "Test Borrower" }),
      leadRecord("self", { createdAt: ago(2) }, { email: "dana@valleyhomeloans.com" }),
      leadRecord("theirs", { createdAt: ago(2), assignedLoId: "lo_2" }),
    ];
    db.crmLeads = [crmRecord("old", { status: "closed", stageUpdatedAt: ago(5) }), crmRecord("new1", { status: "closed", stageUpdatedAt: ago(45) })];
    db.cerebroActions = [
      actionRecord("new1", { id: "s1", status: "sent", createdAt: new Date(Date.parse(ago(10)) + 4 * MINUTE).toISOString(), sentAt: new Date(Date.parse(ago(10)) + 4 * MINUTE).toISOString() }),
      actionRecord("new2", { id: "s2", status: "sent", createdAt: ago(2.9), sentAt: new Date(Date.parse(ago(3)) + 10 * MINUTE).toISOString() }),
      actionRecord("new2", { id: "w1", status: "awaiting_approval", kind: "lead_pick_draft", createdAt: ago(1) }),
      actionRecord("new2", { id: "cb", status: "awaiting_approval", kind: "callback_request", channel: "phone", createdAt: ago(1) }),
      actionRecord("test", { id: "t1", status: "sent", createdAt: ago(1), sentAt: ago(1) }),
      actionRecord("old", { id: "ancient", status: "sent", createdAt: ago(60), sentAt: ago(60) }),
      actionRecord("new1", { id: "gone", status: "dismissed", kind: "lead_pick_draft", createdAt: ago(4) }),
    ];
    db.followUps = [{ id: "fu1", borrowerLeadId: "new1", plan: "day_1_educational_email", channel: "email", recipient: "x@borrowermail.com", bodySummary: "", createdAt: ago(10), scheduledAt: ago(9), status: "sent", sentAt: ago(9) } as never,
      { id: "sms", borrowerLeadId: "new1", plan: "immediate_sms_ack", channel: "sms", recipient: "+15595550100", bodySummary: "", createdAt: ago(10), scheduledAt: ago(10), status: "sent", sentAt: ago(10) } as never,
      { id: "demo", borrowerLeadId: "new2", plan: "day_1_educational_email", channel: "email", recipient: "x@borrowermail.com", bodySummary: "", createdAt: ago(3), scheduledAt: ago(3), status: "sent", sentAt: ago(3), deliveryProvider: "demo" } as never];
    db.appointments = [appointmentRecord("new1", { createdAt: ago(8) }), appointmentRecord("new2", { id: "c", createdAt: ago(2), status: "cancelled" }), appointmentRecord("theirs", { id: "x", loId: "lo_2", createdAt: ago(2) })];
    db.leadAgentRuns = [
      { id: "r1", officerId: "lo_1", ranOn: "2026-12-30", createdAt: ago(2), trigger: "daily", scoreKind: "rule_based", leadsLooked: 2, draftsQueued: 1, picks: [{ leadId: "new1", score: 60, band: "warm", reason: "x", nextStep: "draft", note: "y" }, { leadId: "new2", score: 50, band: "warm", reason: "x", nextStep: "call", note: "y" }] },
      { id: "r2", officerId: "lo_1", ranOn: "2026-12-31", createdAt: ago(1), trigger: "daily", scoreKind: "rule_based", leadsLooked: 2, draftsQueued: 0, picks: [{ leadId: "new1", score: 60, band: "warm", reason: "x", nextStep: "none", note: "y" }, { leadId: "old", score: 60, band: "warm", reason: "x", nextStep: "none", note: "y" }] },
    ];
  });
}

describe("what Cerebro did for you", () => {
  beforeEach(() => {
    delete process.env.CEREBRO_VALUE_SUMMARY_ENABLED;
    seed();
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("counts the officer's own last 30 days from the records", () => {
    const summary = buildValueSummary(readDb(), dana, NOW);
    assert.deepEqual(
      { ...summary, since: undefined },
      {
        since: undefined,
        days: 30,
        newBorrowers: 2,
        emailsSent: 3,
        newBorrowersEmailed: 2,
        medianFirstEmailMinutes: 7,
        callsBooked: 1,
        draftsWaiting: 1,
        borrowersPicked: 2,
        loansClosed: 1,
      },
    );
    assert.equal(summary.since, ago(30));
  });

  it("is empty for an officer with nothing in the window, and says so", () => {
    const quiet = { ...dana, id: "lo_quiet" };
    const summary = buildValueSummary(readDb(), quiet, NOW);
    assert.ok(valueSummaryIsEmpty(summary));
    assert.deepEqual(valueSummaryLines(summary), []);
    assert.equal(summary.medianFirstEmailMinutes, undefined);
  });

  it("puts it in plain lines with no borrower names or contact details", () => {
    const lines = valueSummaryLines(buildValueSummary(readDb(), dana, NOW));
    assert.deepEqual(lines, [
      "2 new borrowers came in",
      "Cerebro sent 3 emails to your borrowers for you",
      "Cerebro emailed 2 of 2 new borrowers, usually 7 minutes after they came in",
      "1 call was booked",
      "Cerebro has 1 draft waiting for your approval",
      "Cerebro picked 2 borrowers for you to contact",
      "1 loan closed",
    ]);
    const { subject, html } = renderValueSummary(buildValueSummary(readDb(), dana, NOW), dana);
    assert.equal(subject, "Your last 30 days with Cerebro");
    assert.doesNotMatch(html, /Morgan|Quartermain|Riley|borrowermail/);
    assert.match(html, /Cerebro sent 3 emails to your borrowers for you/);
    assert.doesNotMatch(`${subject}${html}`, /saved|\$|hours/i);
  });

  it("words long waits in hours and never shows a zero line", () => {
    const lines = valueSummaryLines({ since: ago(30), days: 30, newBorrowers: 4, emailsSent: 0, newBorrowersEmailed: 1, medianFirstEmailMinutes: 150, callsBooked: 0, draftsWaiting: 0, borrowersPicked: 0, loansClosed: 0 });
    assert.deepEqual(lines, ["4 new borrowers came in", "Cerebro emailed 1 of 4 new borrowers, usually about 3 hours after they came in"]);
    const none = valueSummaryLines({ since: ago(30), days: 30, newBorrowers: 4, emailsSent: 0, newBorrowersEmailed: 0, callsBooked: 0, draftsWaiting: 0, borrowersPicked: 0, loansClosed: 0 });
    assert.deepEqual(none, ["4 new borrowers came in"]);
  });

  it("sends nothing while the setting is off", async () => {
    const sent: unknown[] = [];
    assert.equal(await sendDueValueSummaries(NOW, (async (input: unknown) => (sent.push(input), { sent: true })) as never), 0);
    assert.deepEqual(sent, []);
    assert.equal(readDb().loanOfficers[0].lastValueSummaryOn, undefined);
  });

  it("emails it once a month, in the morning, in the first week, and never to demo or opted-out officers", async () => {
    process.env.CEREBRO_VALUE_SUMMARY_ENABLED = "true";
    const demo = { ...dana, id: "lo_demo", email: "demo@loanapilot.ai" };
    const off = { ...dana, id: "lo_off", email: "off@valleyhomeloans.com", dailyRecap: false };
    const free = { ...dana, id: "lo_free", email: "free@valleyhomeloans.com" };
    const twin = { ...dana, id: "lo_twin" };
    seed([dana, demo, off, free, twin]);
    writeDb((db) => {
      db.borrowerLeads.push(leadRecord("f", { createdAt: ago(2), assignedLoId: "lo_free" }), leadRecord("tw", { createdAt: ago(2), assignedLoId: "lo_twin" }), leadRecord("d", { createdAt: ago(2), assignedLoId: "lo_demo" }), leadRecord("o", { createdAt: ago(2), assignedLoId: "lo_off" }));
    });
    const sent: Array<{ to: string; subject: string }> = [];
    const send = (async (input: { to: string; subject: string }) => (sent.push(input), { sent: true })) as never;
    assert.equal(await sendDueValueSummaries(new Date("2027-01-01T14:00:00Z"), send), 0, "6 AM is too early");
    assert.equal(await sendDueValueSummaries(new Date("2026-12-20T16:00:00Z"), send), 0, "not the first week of a month");
    assert.equal(await sendDueValueSummaries(NOW, send), 1);
    assert.deepEqual(sent.map((item) => item.to), ["dana@valleyhomeloans.com"]);
    assert.equal(readDb().loanOfficers[0].lastValueSummaryOn, "2027-01");
    assert.equal(await sendDueValueSummaries(new Date(NOW.getTime() + DAY_MS), send), 0, "already sent this month");
    writeDb((db) => {
      // The draft that was waiting has been dealt with.
      db.cerebroActions = db.cerebroActions.filter((item) => item.status !== "awaiting_approval");
    });
    assert.equal(await sendDueValueSummaries(new Date("2027-02-02T16:00:00Z"), send), 0, "nothing happened in the next month, so no email");
    writeDb((db) => {
      db.borrowerLeads.push(leadRecord("january", { createdAt: "2027-01-20T18:00:00Z" }));
    });
    assert.equal(await sendDueValueSummaries(new Date("2027-02-02T16:00:00Z"), send), 1, "next month");
    delete process.env.CEREBRO_VALUE_SUMMARY_ENABLED;
  });

  it("sends once when both schedulers run at the same moment", async () => {
    process.env.CEREBRO_VALUE_SUMMARY_ENABLED = "true";
    const sent: unknown[] = [];
    const slow = (async (input: unknown) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      sent.push(input);
      return { sent: true };
    }) as never;
    const counts = await Promise.all([sendDueValueSummaries(NOW, slow), sendDueValueSummaries(NOW, slow)]);
    assert.equal(counts[0] + counts[1], 1);
    assert.equal(sent.length, 1);
    delete process.env.CEREBRO_VALUE_SUMMARY_ENABLED;
  });

  it("does not record a month the mail provider refused", async () => {
    process.env.CEREBRO_VALUE_SUMMARY_ENABLED = "true";
    assert.equal(await sendDueValueSummaries(NOW, (async () => ({ sent: false, reason: "down" })) as never), 0);
    assert.equal(readDb().loanOfficers[0].lastValueSummaryOn, undefined);
    delete process.env.CEREBRO_VALUE_SUMMARY_ENABLED;
  });
});
