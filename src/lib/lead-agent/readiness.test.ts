import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scoreLead } from "../scoring/lead-score";
import { hasBookedCall, leadContext } from "./context";
import { readinessFor } from "./readiness";
import { actionRecord, appointmentRecord, chatRecord, crmRecord, daysAgo, leadRecord, message, NOW } from "./test-fixtures";

const lead = leadRecord("a");
const chat = chatRecord("a", [message("user", daysAgo(2)), message("assistant", daysAgo(2)), message("user", daysAgo(1)), message("user", daysAgo(1, new Date(NOW.getTime() - 1000)))]);
const appointment = appointmentRecord("a");
const db = {
  crmLeads: [crmRecord("a", { status: "contacted" }), crmRecord("b")],
  chatSessions: [chat, chatRecord("b", [message("user", daysAgo(1))])],
  appointments: [appointment, appointmentRecord("b")],
  cerebroActions: [actionRecord("a"), actionRecord("b")],
};

describe("readinessFor", () => {
  it("gives the same score as scoreLead called with the lead, its chat and the booked call", () => {
    const direct = scoreLead({ lead, chat, hasAppointment: true, now: NOW });
    assert.deepEqual(readinessFor(leadContext(db, lead), NOW), { ...direct, kind: "rule_based" });
  });

  it("does not count a cancelled appointment as a booked call", () => {
    const ctx = leadContext({ ...db, appointments: [{ ...appointment, status: "cancelled" }] }, lead);
    assert.equal(hasBookedCall(ctx), false);
    assert.ok(!readinessFor(ctx, NOW).reasons.some((reason) => reason.label === "Booked a call"));
  });

  it("treats a lead with no CRM record, chat or appointment as a new lead", () => {
    const ctx = leadContext({ crmLeads: [], chatSessions: [], appointments: [], cerebroActions: [] }, lead);
    assert.equal(ctx.stage, "new_lead");
    assert.equal(ctx.chat, undefined);
    assert.equal(readinessFor(ctx, NOW).kind, "rule_based");
  });

  it("picks only this lead's records", () => {
    const ctx = leadContext(db, lead);
    assert.equal(ctx.stage, "contacted");
    assert.equal(ctx.chat?.id, "chat_a");
    assert.deepEqual(ctx.appointments.map((item) => item.borrowerLeadId), ["a"]);
    assert.deepEqual(ctx.actions.map((item) => item.borrowerLeadId), ["a"]);
  });
});
