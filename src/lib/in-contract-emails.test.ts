import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-in-contract-"));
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
    answers: {
      loanProgram: "FHA",
      name: "Taylor Borrower",
      email: "taylor@borrower-mail.com",
      zip: "93612",
      contactConsent: true,
      ...answers,
    },
    qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "Call", rationale: [] },
  };
}

const officer: LoanOfficerRecord = {
  id: "acct_contract_officer",
  name: "Dana Reyes",
  email: "dana@lender.test",
  nmlsId: "123456",
  company: "Valley Home Loans",
  companyNmlsId: "654321",
  licenses: [{ state: "CA", type: "mlo" }],
  specialties: ["FHA"],
  weeklyWindows: [],
};

describe("in-contract emails", async () => {
  const { readDb, writeDb } = await import("./db");
  const { updateTrackedBorrower, updateTrackerSettings, trackerViewFor } = await import("./borrower-tracker");
  const { composeOutreach, prepareOutreach } = await import("./outreach");
  const { inContractBody, inPartnerServiceArea } = await import("./in-contract-emails");
  const { checkMarketingCompliance } = await import("./ai/marketing-compliance");

  writeDb((db) => {
    db.loanOfficers.push({ ...officer });
    db.borrowerLeads.push(
      lead("lead_contract", officer.id),
      lead("lead_no_consent", officer.id, { contactConsent: false }),
      lead("lead_far", officer.id, { zip: "90210" }),
    );
  });
  const viewer = { userId: officer.id, email: officer.email };
  const now = new Date("2026-11-28T20:00:00Z");
  const jobsFor = (id: string) => readDb().followUps.filter((job) => job.borrowerLeadId === id);

  it("queues the checklist now and the new-home list in ten days when the loan reaches Application", () => {
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_contract", stage: "contacted" }, now).ok, true);
    assert.equal(jobsFor("lead_contract").length, 0, "Contacted queues nothing new");

    updateTrackedBorrower(viewer, { leadId: "lead_contract", stage: "application" }, now);
    const jobs = jobsFor("lead_contract");
    assert.deepEqual(jobs.map((job) => job.plan), ["in_contract_checklist_email", "in_contract_home_prep_email"]);
    assert.equal(jobs[0].scheduledAt, now.toISOString());
    assert.equal(jobs[1].scheduledAt, new Date(now.getTime() + 10 * 86_400_000).toISOString());
    assert.ok(jobs.every((job) => job.channel === "email" && job.recipient === "taylor@borrower-mail.com"));

    // Moving through the in-contract stages, or back in, never queues them twice.
    updateTrackedBorrower(viewer, { leadId: "lead_contract", stage: "processing" }, now);
    updateTrackedBorrower(viewer, { leadId: "lead_contract", stage: "contacted" }, now);
    updateTrackedBorrower(viewer, { leadId: "lead_contract", stage: "underwriting" }, now);
    assert.equal(jobsFor("lead_contract").filter((job) => job.plan.startsWith("in_contract_") && !job.plan.startsWith("in_contract_status_")).length, 2);
  });

  it("queues nothing for a borrower who didn't agree to be contacted", () => {
    updateTrackedBorrower(viewer, { leadId: "lead_no_consent", stage: "application" }, now);
    assert.equal(jobsFor("lead_no_consent").length, 0);
  });

  it("lets the officer turn them off, and the partner line on", () => {
    assert.deepEqual(trackerViewFor(viewer, now).settings, { canChange: true, inContractEmails: true, partnerOffers: false, dailyRecap: true, reviewUrl: "" });
    const off = updateTrackerSettings(viewer, { inContractEmails: false });
    assert.equal(off.ok, true);
    updateTrackedBorrower(viewer, { leadId: "lead_far", stage: "application" }, now);
    assert.equal(jobsFor("lead_far").length, 0, "turned off: nothing is queued");

    const on = updateTrackerSettings(viewer, { inContractEmails: true, partnerOffers: true });
    assert.equal(on.ok, true);
    if (on.ok) assert.deepEqual(on.settings, { canChange: true, inContractEmails: true, partnerOffers: true, dailyRecap: true, reviewUrl: "" });
    const recapOff = updateTrackerSettings(viewer, { dailyRecap: false });
    if (recapOff.ok) assert.equal(recapOff.settings.dailyRecap, false);
    assert.equal(updateTrackerSettings(viewer, { dailyRecap: "no" }).ok, false);
    assert.equal(updateTrackerSettings(viewer, { partnerOffers: "yes" }).ok, false);
    assert.equal(updateTrackerSettings({ userId: "acct_nobody" }, { partnerOffers: true }).ok, false);
  });

  it("adds the partner line only where the officer turned it on and the business serves the ZIP code", () => {
    assert.equal(inPartnerServiceArea("93612"), true);
    assert.equal(inPartnerServiceArea("90210"), false);
    const withPartner = { ...officer, partnerOffers: true };
    const near = composeOutreach("in_contract_home_prep_email", { lead: lead("x1", officer.id), officer: withPartner });
    assert.match(near.body, /Partner offer: .*ahandyremodel\.com.*shares an owner with YPN USA.*free to use any contractor.*isn't paid/);
    const far = composeOutreach("in_contract_home_prep_email", { lead: lead("x2", officer.id, { zip: "90210" }), officer: withPartner });
    assert.doesNotMatch(far.body, /Partner offer/);
    const notChosen = composeOutreach("in_contract_home_prep_email", { lead: lead("x3", officer.id), officer });
    assert.doesNotMatch(notChosen.body, /Partner offer/);
  });

  it("passes the advertising check, and goes out with the officer's NMLS ID and an unsubscribe link", () => {
    for (const plan of ["in_contract_checklist_email", "in_contract_home_prep_email"] as const) {
      const body = inContractBody(plan, "Taylor", "Dana Reyes", { partnerLine: true });
      assert.deepEqual(checkMarketingCompliance({ fields: { message: body }, nmlsId: officer.nmlsId }), []);
      const job = { ...jobsFor("lead_contract").find((item) => item.plan === plan)! };
      const prepared = prepareOutreach(job, { lead: readDb().borrowerLeads.find((item) => item.id === "lead_contract")!, officer });
      assert.match(prepared.text, /NMLS/);
      assert.ok(prepared.unsubscribeUrl);
    }
    assert.match(inContractBody("in_contract_checklist_email", "Taylor", "Dana Reyes"), /no new credit cards/);
    assert.match(inContractBody("in_contract_home_prep_email", "Taylor", "Dana Reyes"), /furniture and appliances, for after closing/);
  });
});

describe("in-contract emails at send time", async () => {
  const { processDueFollowUps } = await import("./automation");
  const { readDb, writeDb } = await import("./db");
  const { inContractJobsFor } = await import("./in-contract-emails");

  // A paid plan: a Free officer's journey emails wait on the daily automation limit before any stop runs.
  const sender: LoanOfficerRecord = {
    ...officer,
    id: "acct_send_officer",
    email: "send@lender.test",
    entitlementTier: "growth",
    entitlementStatus: "active",
  };
  writeDb((db) => {
    db.loanOfficers.push({ ...sender });
    for (const [id, status] of [["lead_send_closed", "closed"], ["lead_send_open", "underwriting"]] as const) {
      // No ZIP code: the sender's ZIP code lookups never run in this test.
      const item = lead(id, sender.id, { zip: undefined });
      db.borrowerLeads.push(item);
      db.crmLeads.push({
        id: `crm_${id}`,
        createdAt: item.createdAt,
        borrowerLeadId: id,
        assignedLoId: sender.id,
        status,
        notes: [],
        qualificationSnapshot: item.qualification,
      });
      db.followUps.push(...inContractJobsFor(item, sender, [], new Date(Date.now() - 60_000)).slice(0, 1));
    }
  });

  it("drops the email once the loan has closed", async () => {
    await processDueFollowUps({ borrowerLeadId: "lead_send_closed" });
    const job = readDb().followUps.find((item) => item.borrowerLeadId === "lead_send_closed");
    assert.equal(job?.status, "cancelled");
    assert.match(job?.lastError ?? "", /loan is at Closed/);
  });

  it("drops it when the officer turned in-contract emails off, even mid-contract", async () => {
    writeDb((db) => {
      db.loanOfficers.find((item) => item.id === sender.id)!.inContractEmails = false;
    });
    await processDueFollowUps({ borrowerLeadId: "lead_send_open" });
    const job = readDb().followUps.find((item) => item.borrowerLeadId === "lead_send_open");
    assert.equal(job?.status, "cancelled");
    assert.match(job?.lastError ?? "", /turned off in-contract emails/);
  });
});
