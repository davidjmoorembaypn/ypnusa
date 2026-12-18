import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AppointmentRecord, BorrowerLeadRecord, CerebroQueuedActionRecord, ChatSessionRecord, CrmLeadRecord } from "../types";
import { leadContext } from "./context";
import { officerContactAt, signalsForLead } from "./signals";
import { actionRecord, appointmentRecord, chatRecord, crmRecord, DAY_MS, daysAgo, leadRecord, message, NOW } from "./test-fixtures";

interface Parts {
  lead?: BorrowerLeadRecord;
  crm?: CrmLeadRecord;
  chat?: ChatSessionRecord;
  appointments?: AppointmentRecord[];
  actions?: CerebroQueuedActionRecord[];
}

function ctxOf(parts: Parts) {
  const lead = parts.lead ?? leadRecord("a");
  return leadContext(
    {
      crmLeads: parts.crm ? [parts.crm] : [],
      chatSessions: parts.chat ? [parts.chat] : [],
      appointments: parts.appointments ?? [],
      cerebroActions: parts.actions ?? [],
    },
    lead,
  );
}

const types = (parts: Parts) => signalsForLead(ctxOf(parts), NOW).map((signal) => signal.type);
/** A call booked for three days ago, made ten days ago. */
const pastCall = (extra: Partial<AppointmentRecord> = {}) => appointmentRecord("a", { start: daysAgo(3), end: daysAgo(3), createdAt: daysAgo(10), ...extra });
const oldLead = (days: number) => leadRecord("a", { createdAt: daysAgo(days) });

describe("signalsForLead", () => {
  it("returned: the borrower wrote again after a week of silence", () => {
    const chat = chatRecord("a", [message("user", daysAgo(12)), message("assistant", daysAgo(12)), message("user", daysAgo(1))]);
    const signals = signalsForLead(ctxOf({ lead: oldLead(12), chat }), NOW);
    assert.deepEqual(signals.map((signal) => signal.type), ["returned"]);
    assert.equal(signals[0].occurredAt, daysAgo(1));
  });

  it("still counts a return when the borrower kept talking after coming back", () => {
    const replied = chatRecord("a", [message("user", daysAgo(12)), message("user", daysAgo(1)), message("assistant", daysAgo(0.9)), message("user", daysAgo(0.8))]);
    const signals = signalsForLead(ctxOf({ lead: oldLead(12), chat: replied }), NOW);
    assert.deepEqual(signals.map((signal) => signal.type), ["returned"]);
    assert.equal(signals[0].occurredAt, daysAgo(1));
    const twoInARow = chatRecord("a", [message("assistant", daysAgo(12)), message("user", daysAgo(1)), message("user", daysAgo(0.9))]);
    assert.deepEqual(types({ lead: oldLead(12), chat: twoInARow }), ["returned"]);
  });

  it("does not call a continuing conversation a return", () => {
    const chat = chatRecord("a", [message("user", daysAgo(2)), message("assistant", daysAgo(2)), message("user", daysAgo(1))]);
    assert.ok(!types({ chat }).includes("returned"));
  });

  it("does not call a chat with only Cerebro's messages a return", () => {
    const chat = chatRecord("a", [message("assistant", daysAgo(12)), message("assistant", daysAgo(1))]);
    assert.ok(!types({ lead: oldLead(12), chat }).includes("returned"));
  });

  it("asked_for_rates: signed up for rate alerts in the last three days", () => {
    const lead = leadRecord("a", { rateAlerts: { channel: "email", optedInAt: daysAgo(1) } });
    assert.ok(types({ lead }).includes("asked_for_rates"));
    const stale = leadRecord("a", { rateAlerts: { channel: "email", optedInAt: daysAgo(5) } });
    assert.ok(!types({ lead: stale }).includes("asked_for_rates"));
  });

  it("ignores rate alerts the borrower opted out of", () => {
    const lead = leadRecord("a", { rateAlerts: { channel: "email", optedInAt: daysAgo(1), optedOutAt: daysAgo(0.5) } });
    assert.ok(!types({ lead }).includes("asked_for_rates"));
  });

  it("asked_for_prequal: asked for a prequalification in the last three days", () => {
    const lead = leadRecord("a", { prequalRequest: { requestedAt: daysAgo(2) } });
    assert.ok(types({ lead }).includes("asked_for_prequal"));
  });

  it("booked: a call booked in the last three days that has not happened yet", () => {
    assert.ok(types({ appointments: [appointmentRecord("a")] }).includes("booked"));
  });

  it("ignores a cancelled appointment for booked and missed_call", () => {
    assert.deepEqual(types({ appointments: [appointmentRecord("a", { status: "cancelled" })] }), []);
    assert.ok(!types({ lead: oldLead(4), appointments: [pastCall({ status: "cancelled" })] }).includes("missed_call"));
  });

  it("missed_call: the call time passed, the lead is still new, and no contact is recorded since", () => {
    const signals = signalsForLead(ctxOf({ lead: oldLead(4), crm: crmRecord("a"), appointments: [pastCall()] }), NOW);
    assert.deepEqual(signals.map((signal) => signal.type), ["missed_call"]);
    assert.equal(signals[0].occurredAt, daysAgo(3));
  });

  it("drops missed_call once the officer made contact after the call time", () => {
    const chat = chatRecord("a", [message("user", daysAgo(4)), message("assistant", daysAgo(2), { author: "officer" })]);
    assert.ok(!types({ lead: oldLead(4), crm: crmRecord("a"), chat, appointments: [pastCall()] }).includes("missed_call"));
  });

  it("drops missed_call once the stage moved on or the call is more than 14 days old", () => {
    assert.ok(!types({ lead: oldLead(4), crm: crmRecord("a", { status: "contacted" }), appointments: [pastCall()] }).includes("missed_call"));
    const longAgo = pastCall({ start: daysAgo(15), end: daysAgo(15), createdAt: daysAgo(20) });
    assert.ok(!types({ lead: oldLead(4), crm: crmRecord("a"), appointments: [longAgo] }).includes("missed_call"));
  });

  it("gives one booked and one missed_call however many calls there are", () => {
    const twoAhead = [appointmentRecord("a"), appointmentRecord("a", { id: "second", createdAt: daysAgo(0.5) })];
    const booked = signalsForLead(ctxOf({ appointments: twoAhead }), NOW);
    assert.deepEqual(booked.map((signal) => signal.type), ["booked"]);
    assert.equal(booked[0].occurredAt, daysAgo(0.5));
    const twoPast = [pastCall({ start: daysAgo(6), end: daysAgo(6) }), pastCall({ id: "later" })];
    const missed = signalsForLead(ctxOf({ lead: oldLead(4), crm: crmRecord("a"), appointments: twoPast }), NOW);
    assert.deepEqual(missed.map((signal) => signal.type), ["missed_call"]);
    assert.equal(missed[0].occurredAt, daysAgo(3));
  });

  it("drops missed_call once the borrower has a new call ahead", () => {
    const rebooked = [pastCall(), appointmentRecord("a", { id: "rebook" })];
    assert.deepEqual(types({ lead: oldLead(4), crm: crmRecord("a"), appointments: rebooked }), ["booked"]);
  });

  it("does not call a lead quiet in the day after a call's time", () => {
    const justHeld = pastCall({ start: daysAgo(0.5), end: daysAgo(0.5) });
    assert.deepEqual(types({ lead: oldLead(10), appointments: [justHeld] }), []);
  });

  it("gone_quiet: seven days with nothing from the borrower and no contact recorded", () => {
    const chat = chatRecord("a", [message("user", daysAgo(9)), message("assistant", daysAgo(9))]);
    const signals = signalsForLead(ctxOf({ lead: oldLead(10), crm: crmRecord("a", { status: "contacted" }), chat }), NOW);
    assert.deepEqual(signals.map((signal) => signal.type), ["gone_quiet"]);
    assert.equal(signals[0].occurredAt, daysAgo(2));
  });

  it("stops gone_quiet after 30 days and when the officer was in touch this week", () => {
    assert.deepEqual(types({ lead: oldLead(31) }), []);
    const sent = actionRecord("a", { status: "sent", sentAt: daysAgo(2) });
    assert.deepEqual(types({ lead: oldLead(10), actions: [sent] }), []);
    const staged = crmRecord("a", { status: "contacted", stageUpdatedAt: daysAgo(3) });
    assert.deepEqual(types({ lead: oldLead(10), crm: staged }), []);
  });

  it("loan_milestone: a closed loan reaches six months", () => {
    const closedAt = "2026-06-10T18:00:00.000Z";
    const signals = signalsForLead(ctxOf({ lead: oldLead(300), crm: crmRecord("a", { status: "closed", stageUpdatedAt: closedAt }) }), NOW);
    assert.deepEqual(signals.map((signal) => signal.type), ["loan_milestone"]);
    assert.equal(signals[0].detail, "6mo");
    assert.equal(signals[0].occurredAt, "2026-12-10T18:00:00.000Z");
  });

  it("gives no loan_milestone when the closing date is missing or unreadable", () => {
    assert.deepEqual(types({ lead: oldLead(300), crm: crmRecord("a", { status: "closed" }) }), []);
    assert.deepEqual(types({ lead: oldLead(300), crm: crmRecord("a", { status: "closed", stageUpdatedAt: "not a date" }) }), []);
  });

  it("a closed loan produces nothing but a milestone", () => {
    const lead = leadRecord("a", { createdAt: daysAgo(300), rateAlerts: { channel: "email", optedInAt: daysAgo(1) } });
    assert.deepEqual(types({ lead, crm: crmRecord("a", { status: "closed", stageUpdatedAt: daysAgo(40) }) }), []);
  });

  it("returns nothing for a test lead, an in-contract loan or a lost one", () => {
    const fresh = { rateAlerts: { channel: "email" as const, optedInAt: daysAgo(1) } };
    assert.deepEqual(types({ lead: leadRecord("a", fresh, { name: "Test Borrower" }) }), []);
    assert.deepEqual(types({ lead: leadRecord("a", fresh), crm: crmRecord("a", { status: "underwriting" }) }), []);
    assert.deepEqual(types({ lead: leadRecord("a", fresh), crm: crmRecord("a", { status: "lost" }) }), []);
  });

  it("does not throw on an unreadable createdAt", () => {
    assert.deepEqual(types({ lead: leadRecord("a", { createdAt: "garbage" }) }), []);
  });

  it("stamps each signal with the lead id, the assigned officer id and source platform", () => {
    const lead = leadRecord("a", { assignedLoId: "lo_9", prequalRequest: { requestedAt: daysAgo(1) } });
    const [signal] = signalsForLead(ctxOf({ lead }), NOW);
    assert.deepEqual({ leadId: signal.leadId, officerId: signal.officerId, source: signal.source }, { leadId: "a", officerId: "lo_9", source: "platform" });
  });
});

describe("officerContactAt", () => {
  it("is the latest of an officer chat message, a sent queue item and a stage change", () => {
    const chat = chatRecord("a", [message("user", daysAgo(9)), message("assistant", daysAgo(6), { author: "officer" }), message("assistant", daysAgo(1))]);
    const ctx = ctxOf({
      crm: crmRecord("a", { stageUpdatedAt: daysAgo(8) }),
      chat,
      actions: [actionRecord("a", { status: "sent", sentAt: daysAgo(4) }), actionRecord("a", { id: "x" })],
    });
    assert.equal(officerContactAt(ctx), daysAgo(4));
    assert.equal(officerContactAt(ctxOf({})), undefined);
    assert.ok(DAY_MS > 0);
  });
});
