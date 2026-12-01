import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, CrmLeadRecord, LoanOfficerRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-loan-stage-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

function lead(id: string, assignedLoId: string, overrides: Partial<BorrowerLeadRecord> = {}): BorrowerLeadRecord {
  return {
    id,
    createdAt: "2026-11-20T18:00:00.000Z",
    funnelSource: "unit_test",
    assignedLoId,
    crmLeadId: `crm_${id}`,
    answers: {
      loanProgram: "FHA",
      purchaseRefiIntent: "purchase",
      name: "Taylor Borrower",
      email: "taylor@borrower-mail.com",
      phone: "+15555550123",
      zip: "93618",
      contactConsent: true,
    },
    qualification: {
      leadQuality: "strong",
      urgency: "high",
      programScores: { overallScore: 70 },
      recommendedNextStep: "Call",
      rationale: [],
    },
    ...overrides,
  };
}

function crmLead(borrowerLeadId: string, assignedLoId: string, status: string): CrmLeadRecord {
  return {
    id: `crm_${borrowerLeadId}`,
    createdAt: "2026-11-20T18:00:00.000Z",
    borrowerLeadId,
    assignedLoId,
    status,
    notes: [],
    qualificationSnapshot: lead(borrowerLeadId, assignedLoId).qualification,
  };
}

describe("loan stages", async () => {
  const { followUpDue, followUpsAllowed, loanStageOf, parseFollowUpDate, todayIn } = await import("./loan-stage");

  it("maps the intake's status, stage ids and CRM wording to a stage", () => {
    assert.equal(loanStageOf(undefined), "new_lead");
    assert.equal(loanStageOf("new_ai_routed"), "new_lead");
    assert.equal(loanStageOf("application"), "application");
    assert.equal(loanStageOf("Contacted"), "contacted");
    assert.equal(loanStageOf("Application"), "application");
    assert.equal(loanStageOf("Application complete"), "application");
    assert.equal(loanStageOf("Under contract"), "application");
    assert.equal(loanStageOf("In Processing"), "processing");
    assert.equal(loanStageOf("Conditional approval"), "underwriting");
    assert.equal(loanStageOf("Clear to Close"), "clear_to_close");
    assert.equal(loanStageOf("Funded"), "closed");
    assert.equal(loanStageOf("Won"), "closed");
    assert.equal(loanStageOf("Not interested"), "lost");
    assert.equal(loanStageOf("do_not_contact"), "lost");
    assert.equal(loanStageOf("Something else"), "new_lead");
  });

  it("lets nurture emails go only to New lead and Contacted, and nothing to Closed or Lost", () => {
    assert.equal(followUpsAllowed("new_lead", "nurture"), true);
    assert.equal(followUpsAllowed("contacted", "nurture"), true);
    for (const stage of ["application", "processing", "underwriting", "clear_to_close", "closed", "lost"] as const) {
      assert.equal(followUpsAllowed(stage, "nurture"), false, stage);
    }
    // What the borrower asked for (a rate alert) still goes during the loan, never after it ends.
    assert.equal(followUpsAllowed("underwriting", "requested"), true);
    assert.equal(followUpsAllowed("closed", "requested"), false);
    assert.equal(followUpsAllowed("lost", "requested"), false);
  });

  it("accepts only real calendar dates and works out what is due in the officer's day", () => {
    assert.equal(parseFollowUpDate("2026-12-01"), "2026-12-01");
    assert.equal(parseFollowUpDate("2026-02-30"), undefined);
    assert.equal(parseFollowUpDate("12/01/2026"), undefined);
    assert.equal(parseFollowUpDate(20261201), undefined);
    // 6:30pm on Nov 28 in California is already Nov 29 in UTC.
    assert.equal(todayIn("America/Los_Angeles", new Date("2026-11-29T02:30:00Z")), "2026-11-28");
    assert.equal(followUpDue("2026-11-27", "2026-11-28"), "overdue");
    assert.equal(followUpDue("2026-11-28", "2026-11-28"), "today");
    assert.equal(followUpDue("2026-12-02", "2026-11-28"), "later");
    assert.equal(followUpDue(undefined, "2026-11-28"), undefined);
  });
});

describe("borrower tracker", async () => {
  const { readDb, writeDb } = await import("./db");
  const { trackerViewFor, updateTrackedBorrower } = await import("./borrower-tracker");
  const { HOUSE_OFFICER_ID } = await import("./crm");

  writeDb((db) => {
    db.borrowerLeads.push(
      lead("lead_mine_a", "acct_officer_a"),
      lead("lead_mine_b", "acct_officer_a", { createdAt: "2026-11-25T18:00:00.000Z" }),
      lead("lead_other", "acct_officer_b"),
      lead("lead_house", HOUSE_OFFICER_ID),
    );
    db.crmLeads.push(crmLead("lead_mine_a", "acct_officer_a", "new_ai_routed"));
  });
  const viewer = { userId: "acct_officer_a", email: "a@lender.test" };
  const now = new Date("2026-11-29T02:30:00Z");

  it("shows only the officer's own borrowers, all starting at New lead with no setup", () => {
    const view = trackerViewFor(viewer, now);
    assert.deepEqual(view.borrowers.map((row) => row.leadId).sort(), ["lead_mine_a", "lead_mine_b"]);
    assert.equal(view.counts.new_lead, 2);
    assert.equal(view.today, "2026-11-28");
    assert.equal(view.dueNow, 0);
    // The officer's own leads show contact details.
    assert.equal(view.borrowers[0].phone, "+15555550123");
  });

  it("saves a stage, a note and a follow-up day, and counts what is due today", () => {
    const result = updateTrackedBorrower(viewer, { leadId: "lead_mine_b", stage: "application", note: " Waiting on pay stubs\u0007 ", followUpOn: "2026-11-28" }, now);
    assert.equal(result.ok, true);
    // lead_mine_b had no CRM lead yet: one is made for it.
    const crm = readDb().crmLeads.find((row) => row.borrowerLeadId === "lead_mine_b");
    assert.equal(crm?.status, "application");
    assert.equal(crm?.officerNote, "Waiting on pay stubs");
    assert.equal(crm?.followUpOn, "2026-11-28");
    assert.equal(crm?.stageUpdatedAt, now.toISOString());

    const view = trackerViewFor(viewer, now);
    assert.equal(view.counts.application, 1);
    assert.equal(view.counts.new_lead, 1);
    assert.equal(view.dueNow, 1);
    assert.equal(view.borrowers[0].leadId, "lead_mine_b", "a follow-up due today is listed first");

    // Clearing the day and the note.
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_mine_b", followUpOn: null, note: "" }, now).ok, true);
    const cleared = readDb().crmLeads.find((row) => row.borrowerLeadId === "lead_mine_b");
    assert.equal(cleared?.followUpOn, undefined);
    assert.equal(cleared?.officerNote, undefined);
    assert.equal(cleared?.status, "application");
  });

  it("does not count a follow-up day on a Closed or Lost loan as due", () => {
    updateTrackedBorrower(viewer, { leadId: "lead_mine_a", stage: "lost", followUpOn: "2026-11-20" }, now);
    assert.equal(trackerViewFor(viewer, now).dueNow, 0);
  });

  it("never lets an officer see or change another officer's borrower", () => {
    const result = updateTrackedBorrower(viewer, { leadId: "lead_other", stage: "closed" }, now);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "NOT_FOUND");
    assert.equal(readDb().crmLeads.some((row) => row.borrowerLeadId === "lead_other"), false);
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_house", stage: "closed" }, now).ok, false);
  });

  it("lets an admin work the house book", () => {
    const admin = { userId: "acct_admin", isAdmin: true };
    assert.deepEqual(trackerViewFor(admin, now).borrowers.map((row) => row.leadId), ["lead_house"]);
    assert.equal(updateTrackedBorrower(admin, { leadId: "lead_house", stage: "contacted" }, now).ok, true);
  });

  it("rejects a stage that isn't on the list, a bad date and an empty change", () => {
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_mine_a", stage: "won" }, now).ok, false);
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_mine_a", followUpOn: "tomorrow" }, now).ok, false);
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_mine_a" }, now).ok, false);
  });
});

describe("Cerebro's own emails follow the loan stage", async () => {
  const { readDb, writeDb } = await import("./db");
  const { decideDispatch } = await import("./cerebro-dispatch");

  const officer: LoanOfficerRecord = {
    id: "acct_stage_officer",
    name: "Stage Officer",
    email: "stage@lender.test",
    nmlsId: "123456",
    specialties: ["FHA"],
    weeklyWindows: [],
    licenses: [{ state: "CA", type: "ca_dre", number: "01234567" }],
  };
  const borrower = lead("lead_stage", officer.id);
  writeDb((db) => {
    db.borrowerLeads.push(borrower);
    db.crmLeads.push(crmLead(borrower.id, officer.id, "processing"));
  });

  function action(kind: CerebroQueuedActionRecord["kind"], overrides: Partial<CerebroQueuedActionRecord> = {}): CerebroQueuedActionRecord {
    return {
      id: `cq_${kind}`,
      createdAt: "2026-11-27T18:00:00.000Z",
      updatedAt: "2026-11-27T18:00:00.000Z",
      loId: officer.id,
      borrowerLeadId: borrower.id,
      kind,
      status: "awaiting_approval",
      channel: "email",
      subject: "Checking in",
      body: "Hi Taylor, just checking in. Stage Officer, NMLS #123456",
      source: "follow_up_run",
      ...overrides,
    };
  }
  const noon = new Date("2026-11-28T20:00:00Z");

  it("holds an unapproved check-in for the officer once the loan is past Contacted", () => {
    const decision = decideDispatch(action("follow_up_draft"), borrower, officer, readDb(), noon);
    assert.equal(decision.action, "needs_officer");
    if (decision.action === "needs_officer") assert.match(decision.reason, /at Processing/);
  });

  it("does not stop a rate alert the borrower asked for while the loan is in process", () => {
    const decision = decideDispatch(action("rate_alert_draft"), borrower, officer, readDb(), noon);
    assert.doesNotMatch(decision.action === "needs_officer" ? decision.reason : "", /loan is at/);
  });

  it("stops even a rate alert once the loan is Closed", () => {
    writeDb((db) => {
      db.crmLeads.find((row) => row.borrowerLeadId === borrower.id)!.status = "closed";
    });
    const decision = decideDispatch(action("rate_alert_draft"), borrower, officer, readDb(), noon);
    assert.equal(decision.action, "needs_officer");
    if (decision.action === "needs_officer") assert.match(decision.reason, /at Closed/);
  });
});
