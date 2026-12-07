import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-recap-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

const officer: LoanOfficerRecord = {
  id: "acct_recap_officer",
  name: "Dana Reyes",
  email: "dana@lender.test",
  specialties: ["FHA"],
  weeklyWindows: [],
  calendarTimeZone: "America/Los_Angeles",
};
const quiet: LoanOfficerRecord = { ...officer, id: "acct_quiet", email: "quiet@lender.test" };
const optedOut: LoanOfficerRecord = { ...officer, id: "acct_off", email: "off@lender.test", dailyRecap: false };
const demo: LoanOfficerRecord = { ...officer, id: "lo_jordan_lee", email: "jordan@loanapilot.ai" };

function lead(id: string, loId: string, createdAt: string, name = "Taylor Borrower"): BorrowerLeadRecord {
  return {
    id,
    createdAt,
    funnelSource: "unit_test",
    assignedLoId: loId,
    crmLeadId: `crm_${id}`,
    answers: { loanProgram: "FHA", name, email: `${id}@borrower-mail.com`, phone: "5595550100", contactConsent: true },
    qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "Call", rationale: [] },
  };
}

describe("morning catch-up for a busy officer", async () => {
  const { readDb, writeDb } = await import("./db");
  const { buildOfficerRecap, renderOfficerRecap, sendDueOfficerRecaps, recapIsEmpty } = await import("./officer-recap");

  // 8:00 AM Pacific on Dec 1.
  const now = new Date("2026-12-01T16:00:00Z");
  writeDb((db) => {
    db.loanOfficers.push({ ...officer }, { ...quiet }, { ...optedOut }, { ...demo });
    db.borrowerLeads.push(
      lead("lead_new", officer.id, "2026-12-01T02:00:00Z", "Taylor Borrower"),
      lead("lead_old", officer.id, "2026-11-01T02:00:00Z", "Morgan Buyer"),
      lead("lead_off", optedOut.id, "2026-12-01T02:00:00Z"),
      lead("lead_demo", demo.id, "2026-12-01T02:00:00Z"),
    );
    db.crmLeads.push({ id: "crm_lead_old", createdAt: "2026-11-01T02:00:00Z", borrowerLeadId: "lead_old", assignedLoId: officer.id, status: "underwriting", stageUpdatedAt: "2026-11-30T22:00:00Z", notes: [], qualificationSnapshot: undefined as never });
    db.followUps.push({ id: "fu_1", borrowerLeadId: "lead_new", plan: "day_1_educational_email", channel: "email", recipient: "x@y.com", scheduledAt: "2026-12-01T03:00:00Z", status: "sent", sentAt: "2026-12-01T03:00:00Z", bodySummary: "", createdAt: "2026-12-01T02:00:00Z" });
    db.cerebroActions.push({ id: "cq_1", createdAt: "2026-12-01T05:00:00Z", updatedAt: "2026-12-01T05:00:00Z", loId: officer.id, borrowerLeadId: "lead_old", kind: "callback_request", status: "awaiting_approval", channel: "phone", body: "Call me", source: "public_chat" } as never);
    db.appointments.push({ id: "appt_1", borrowerLeadId: "lead_new", loId: officer.id, start: "2026-12-01T19:30:00Z", end: "2026-12-01T20:00:00Z", createdAt: "2026-12-01T05:00:00Z" } as never);
  });

  it("sums up the last 24 hours with first names only", () => {
    const recap = buildOfficerRecap(readDb().loanOfficers.find((o) => o.id === officer.id)!, now);
    assert.deepEqual(recap.newBorrowers, ["Taylor"]);
    assert.equal(recap.cerebroEmailsSent, 1);
    assert.deepEqual(recap.stageChanges, [{ borrower: "Morgan", stage: "Underwriting" }]);
    assert.deepEqual(recap.waitingForYou, [{ borrower: "Morgan", what: "wants a call back" }]);
    assert.equal(recap.appointmentsToday.length, 1);
    const { subject, html } = renderOfficerRecap(recap, officer);
    assert.match(subject, /1 thing waiting for you/);
    assert.match(html, /11:30 AM with Taylor/);
    assert.doesNotMatch(html, /borrower-mail\.com|5595550100/);
    assert.ok(recapIsEmpty(buildOfficerRecap(quiet, now)));
  });

  it("sends once a day after 7 AM their time, skips quiet days, opt-outs and demo officers", async () => {
    const sent: string[] = [];
    const send = (async (input: { to: string }) => {
      sent.push(input.to);
      return { sent: true };
    }) as never;
    assert.equal(await sendDueOfficerRecaps(new Date("2026-12-01T14:00:00Z"), send), 0, "6 AM Pacific is too early");
    assert.equal(await sendDueOfficerRecaps(now, send), 1);
    assert.deepEqual(sent, ["dana@lender.test"]);
    assert.equal(await sendDueOfficerRecaps(new Date("2026-12-01T20:00:00Z"), send), 0, "already sent today");
    writeDb((db) => {
      db.loanOfficers.find((o) => o.id === officer.id)!.lastRecapOn = undefined;
    });
    assert.equal(await sendDueOfficerRecaps(new Date("2026-12-01T22:49:00Z"), send), 0, "2:49 PM Pacific: too late for a morning catch-up");
    assert.equal(await sendDueOfficerRecaps(now, send), 1);
    assert.equal(readDb().loanOfficers.find((o) => o.id === officer.id)?.lastRecapOn, "2026-12-01");
  });

  it("leaves test leads out of every part of it", () => {
    writeDb((db) => {
      db.borrowerLeads.push(lead("lead_test", officer.id, "2026-12-01T03:00:00Z", "Test Lead (claude test)"));
      db.borrowerLeads.push({ ...lead("lead_test_domain", officer.id, "2026-12-01T03:00:00Z", "Pat Probe"), answers: { loanProgram: "FHA", name: "Pat Probe", email: "pat@example.com", contactConsent: true } });
      db.cerebroActions.push({ id: "cq_test", createdAt: "2026-12-01T05:00:00Z", updatedAt: "2026-12-01T05:00:00Z", loId: officer.id, borrowerLeadId: "lead_test", kind: "prequal_letter_draft", status: "awaiting_approval", channel: "email", body: "x", source: "officer_chat" } as never);
    });
    const recap = buildOfficerRecap(readDb().loanOfficers.find((o) => o.id === officer.id)!, now);
    assert.deepEqual(recap.newBorrowers, ["Taylor"]);
    assert.equal(recap.waitingForYou.length, 1);
  });

  it("leaves out the officer booking themselves to try it", () => {
    writeDb((db) => {
      db.borrowerLeads.push(lead("lead_self", officer.id, "2026-12-01T04:00:00Z", "Dana Reyes"));
      db.appointments.push({ id: "appt_self", borrowerLeadId: "lead_self", loId: officer.id, start: "2026-12-01T16:00:00Z", end: "2026-12-01T16:30:00Z", createdAt: "2026-12-01T04:00:00Z" } as never);
    });
    const recap = buildOfficerRecap(readDb().loanOfficers.find((o) => o.id === officer.id)!, now);
    assert.deepEqual(recap.newBorrowers, ["Taylor"]);
    assert.equal(recap.appointmentsToday.length, 1);
  });

  it("does not record a recap the mail provider refused", async () => {
    writeDb((db) => {
      db.loanOfficers.find((o) => o.id === officer.id)!.lastRecapOn = undefined;
    });
    const refused = (async () => ({ sent: false, reason: "down" })) as never;
    assert.equal(await sendDueOfficerRecaps(now, refused), 0);
    assert.equal(readDb().loanOfficers.find((o) => o.id === officer.id)?.lastRecapOn, undefined);
  });
});
