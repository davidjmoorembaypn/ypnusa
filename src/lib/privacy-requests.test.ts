import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, describe, it } from "node:test";
import type { BorrowerLeadRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-privacy-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

function lead(id: string, email: string, phone: string, sessionId?: string): BorrowerLeadRecord {
  return {
    id,
    createdAt: new Date().toISOString(),
    assignedLoId: "lo_house_owner",
    crmLeadId: `crm_${id}`,
    ...(sessionId ? { sessionId } : {}),
    answers: { loanProgram: "FHA", name: "Pat Example", email, phone, zip: "93618", contactConsent: true },
    qualification: { leadQuality: "strong", urgency: "high", programScores: { overallScore: 70 }, recommendedNextStep: "Call", rationale: [] },
  } as unknown as BorrowerLeadRecord;
}

describe("borrower privacy requests", () => {
  let db: typeof import("./db");
  let privacy: typeof import("./privacy-requests");

  before(async () => {
    db = await import("./db");
    privacy = await import("./privacy-requests");
    db.writeDb((store) => {
      store.borrowerLeads.push(lead("lead_a", "Pat@Example.com", "(559) 555-0147", "sess_a"));
      store.borrowerLeads.push(lead("lead_other", "someone@else.com", "559-555-0199"));
      store.sessions.push({
        id: "sess_a",
        createdAt: new Date().toISOString(),
        funnelSource: "test",
        loanProgram: "FHA",
        answers: { loanProgram: "FHA", email: "pat@example.com" },
        status: "crm_synced",
        borrowerLeadId: "lead_a",
      } as never);
      store.crmLeads.push({ id: "crm_lead_a", borrowerLeadId: "lead_a" } as never, { id: "crm_lead_other", borrowerLeadId: "lead_other" } as never);
      store.loAlerts.push({ id: "alert_a", borrowerLeadId: "lead_a" } as never);
      store.followUps.push(
        { id: "fu_a", borrowerLeadId: "lead_a", recipient: "pat@example.com", status: "pending" } as never,
        { id: "fu_other", borrowerLeadId: "lead_other", recipient: "someone@else.com", status: "pending" } as never,
      );
      store.appointments.push({ id: "appt_a", borrowerLeadId: "lead_a" } as never);
      store.chatSessions.push(
        { id: "chat_a", borrowerLeadId: "lead_a", messages: [{ role: "user", content: "hi" }], capturedFields: {} } as never,
        { id: "chat_phone_only", messages: [], capturedFields: { phone: "+1 559 555 0147" } } as never,
        { id: "chat_officer", audience: "officer", messages: [], capturedFields: { email: "pat@example.com" } } as never,
      );
      store.propertyEvaluations.push({ id: "pe_a", email: "PAT@example.com", name: "Pat" } as never);
      store.analyticsEvents.push(
        { id: "ev_a", type: "intake_completed", createdAt: "", payload: { borrowerLeadId: "lead_a" } },
        { id: "ev_other", type: "intake_completed", createdAt: "", payload: { borrowerLeadId: "lead_other" } },
      );
      store.consents.push(
        { id: "c_grant", borrowerLeadId: "lead_a", channel: "sms", granted: true, source: "intake_form", textShown: "I agree, Pat", at: "2026-11-01T00:00:00Z" },
        { id: "c_optout", borrowerLeadId: "lead_a", channel: "sms", granted: false, source: "sms_stop", textShown: "STOP", at: "2026-11-02T00:00:00Z" },
      );
    });
  });

  it("refuses a lookup with no usable email or phone", () => {
    assert.throws(() => privacy.lookupPrivacyData({ email: "not-an-email", phone: "123" }), { code: "PRIVACY_LOOKUP_INVALID" });
  });

  it("finds a borrower by email in any case, across every linked collection, and nobody else", () => {
    const match = privacy.lookupPrivacyData({ email: " pat@EXAMPLE.com " });
    assert.deepEqual(match.leadIds, ["lead_a"]);
    assert.deepEqual(match.ids.borrowerLeads, ["lead_a"]);
    assert.deepEqual(match.ids.sessions, ["sess_a"]);
    assert.deepEqual(match.ids.crmLeads, ["crm_lead_a"]);
    assert.deepEqual(match.ids.loAlerts, ["alert_a"]);
    assert.deepEqual(match.ids.followUps, ["fu_a"]);
    assert.deepEqual(match.ids.appointments, ["appt_a"]);
    assert.deepEqual(match.ids.chatSessions, ["chat_a"], "an officer's own chat is never matched");
    assert.deepEqual(match.ids.propertyEvaluations, ["pe_a"]);
    assert.deepEqual(match.ids.analyticsEvents, ["ev_a"]);
    assert.deepEqual(match.ids.consents.sort(), ["c_grant", "c_optout"]);
  });

  it("finds the same person by phone in any format, including a chat that only has the phone", () => {
    const match = privacy.lookupPrivacyData({ phone: "15595550147" });
    assert.deepEqual(match.leadIds, ["lead_a"]);
    assert.ok(match.ids.chatSessions.includes("chat_phone_only"));
    assert.ok(!match.ids.borrowerLeads.includes("lead_other"));
  });

  it("exports a copy of every matched record", () => {
    const copy = privacy.exportPrivacyData({ email: "pat@example.com" });
    assert.equal(copy.records.borrowerLeads?.length, 1);
    assert.equal(copy.records.chatSessions?.length, 1);
    assert.equal(copy.total, privacy.lookupPrivacyData({ email: "pat@example.com" }).total);
  });

  it("erases the borrower, keeps their opt-out without its wording, and leaves everyone else alone", () => {
    const result = privacy.erasePrivacyData({ email: "pat@example.com", phone: "5595550147" });
    assert.equal(result.keptOptOuts, 1);
    assert.equal(result.removed.borrowerLeads, 1);
    assert.equal(result.removed.consents, 1);

    const store = db.readDb();
    assert.deepEqual(store.borrowerLeads.map((l) => l.id), ["lead_other"]);
    assert.deepEqual(store.followUps.map((f) => f.id), ["fu_other"]);
    assert.deepEqual(store.crmLeads.map((c) => c.id), ["crm_lead_other"]);
    assert.deepEqual(store.analyticsEvents.map((e) => e.id).filter((id) => id.startsWith("ev_")), ["ev_other"]);
    assert.deepEqual(store.chatSessions.map((c) => c.id), ["chat_officer"]);
    assert.equal(store.sessions.length, 0);
    assert.equal(store.propertyEvaluations.length, 0);
    const optOut = store.consents.find((c) => c.id === "c_optout");
    assert.ok(optOut, "the opt-out stays");
    assert.equal(optOut?.textShown, undefined);
    assert.equal(store.consents.find((c) => c.id === "c_grant"), undefined);

    const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "store.json"), "utf8"));
    onDisk.chatSessions = onDisk.chatSessions.filter((c: { id: string }) => c.id !== "chat_officer");
    assert.ok(!JSON.stringify(onDisk).toLowerCase().includes("pat@example.com"), "the email is gone from the data file");
    assert.equal(privacy.lookupPrivacyData({ email: "pat@example.com" }).total, 0);
  });
});
