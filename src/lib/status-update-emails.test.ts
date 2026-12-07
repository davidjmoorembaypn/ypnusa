import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-status-update-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.OUTREACH_WEBHOOK_URL;
delete process.env.RESEND_API_KEY;
delete process.env.SENDGRID_API_KEY;
delete process.env.TWILIO_ACCOUNT_SID;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

function lead(id: string, assignedLoId: string, answers: Partial<BorrowerLeadRecord["answers"]> = {}): BorrowerLeadRecord {
  return {
    id,
    createdAt: "2026-11-20T18:00:00.000Z",
    funnelSource: "unit_test",
    assignedLoId,
    crmLeadId: `crm_${id}`,
    answers: { loanProgram: "FHA", name: "Taylor Borrower", email: "taylor@borrower-mail.com", contactConsent: true, ...answers },
    qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "Call", rationale: [] },
  };
}

const officer: LoanOfficerRecord = {
  id: "acct_status_officer",
  name: "Dana Reyes",
  email: "dana@lender.test",
  nmlsId: "123456",
  company: "Valley Home Loans",
  companyNmlsId: "654321",
  licenses: [{ state: "CA", type: "mlo" }],
  specialties: ["FHA"],
  weeklyWindows: [],
  entitlementTier: "growth",
  entitlementStatus: "active",
};

describe("status updates while the officer is busy", async () => {
  const { readDb, writeDb } = await import("./db");
  const { updateTrackedBorrower } = await import("./borrower-tracker");
  const { statusUpdateBody, STATUS_UPDATE_PLANS } = await import("./in-contract-emails");
  const { prepareOutreach } = await import("./outreach");
  const { processDueFollowUps } = await import("./automation");
  const { checkMarketingCompliance } = await import("./ai/marketing-compliance");

  writeDb((db) => {
    db.loanOfficers.push({ ...officer });
    db.borrowerLeads.push(lead("lead_status", officer.id), lead("lead_status_no_consent", officer.id, { contactConsent: false }), lead("lead_moved", officer.id));
  });
  const viewer = { userId: officer.id, email: officer.email };
  const plansFor = (id: string) => readDb().followUps.filter((job) => job.borrowerLeadId === id).map((job) => job.plan);

  it("queues one note per stage, once, as the officer moves the loan along", () => {
    const now = new Date("2026-11-28T20:00:00Z");
    for (const stage of ["application", "processing", "underwriting", "clear_to_close"] as const) {
      assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_status", stage }, now).ok, true);
    }
    updateTrackedBorrower(viewer, { leadId: "lead_status", stage: "underwriting" }, now);
    updateTrackedBorrower(viewer, { leadId: "lead_status", stage: "clear_to_close" }, now);
    const plans = plansFor("lead_status");
    for (const plan of Object.values(STATUS_UPDATE_PLANS)) assert.equal(plans.filter((p) => p === plan).length, 1, plan);
  });

  it("queues nothing for a borrower who didn't agree to be contacted", () => {
    updateTrackedBorrower(viewer, { leadId: "lead_status_no_consent", stage: "processing" });
    assert.deepEqual(plansFor("lead_status_no_consent"), []);
  });

  it("promises no date, approval or rate, passes the advertising check and carries NMLS and unsubscribe", () => {
    for (const plan of Object.values(STATUS_UPDATE_PLANS)) {
      const body = statusUpdateBody(plan, "Taylor", "Dana Reyes");
      assert.doesNotMatch(body, /guarantee|approved for|% |APR|by (monday|friday)|will close on/i);
      assert.deepEqual(checkMarketingCompliance({ fields: { message: body }, nmlsId: officer.nmlsId }), []);
      const job = readDb().followUps.find((item) => item.borrowerLeadId === "lead_status" && item.plan === plan)!;
      const prepared = prepareOutreach(job, { lead: readDb().borrowerLeads.find((item) => item.id === "lead_status")!, officer });
      assert.match(prepared.text, /NMLS/);
      assert.ok(prepared.unsubscribeUrl);
    }
    assert.match(statusUpdateBody("in_contract_status_clear_to_close", "Taylor", "Dana"), /never one from an unexpected email/);
  });

  it("drops a note at send time when the loan has already moved to another stage", async () => {
    updateTrackedBorrower(viewer, { leadId: "lead_moved", stage: "processing" }, new Date(Date.now() - 60_000));
    updateTrackedBorrower(viewer, { leadId: "lead_moved", stage: "lost" }, new Date(Date.now() - 30_000));
    await processDueFollowUps({ borrowerLeadId: "lead_moved" });
    const job = readDb().followUps.find((item) => item.borrowerLeadId === "lead_moved" && item.plan === "in_contract_status_processing");
    assert.equal(job?.status, "cancelled");
  });
});
