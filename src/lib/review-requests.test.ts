import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-review-requests-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.OUTREACH_WEBHOOK_URL;
delete process.env.RESEND_API_KEY;
delete process.env.SENDGRID_API_KEY;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

function lead(id: string, assignedLoId: string, answers: Partial<BorrowerLeadRecord["answers"]> = {}): BorrowerLeadRecord {
  return {
    id,
    createdAt: "2026-11-20T18:00:00.000Z",
    funnelSource: "unit_test",
    assignedLoId,
    crmLeadId: `crm_${id}`,
    answers: { loanProgram: "FHA", name: "Taylor Borrower", email: "taylor@borrower-mail.com", zip: "93291", contactConsent: true, ...answers },
    qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "Call", rationale: [] },
  };
}

const officer: LoanOfficerRecord = {
  id: "acct_review_officer",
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

describe("review requests when a loan closes", async () => {
  const { readDb, writeDb } = await import("./db");
  const { updateTrackedBorrower, updateTrackerSettings } = await import("./borrower-tracker");
  const { cleanReviewUrl } = await import("./review-requests");
  const { decideDispatch, SELF_SEND_SINCE } = await import("./cerebro-dispatch");
  const { cerebroSendsIt } = await import("./cerebro-queue");
  const { checkMarketingCompliance } = await import("./ai/marketing-compliance");

  writeDb((db) => {
    db.loanOfficers.push({ ...officer });
    db.borrowerLeads.push(lead("lead_close_a", officer.id), lead("lead_close_b", officer.id), lead("lead_close_no_email", officer.id, { email: undefined }));
  });
  const viewer = { userId: officer.id, email: officer.email };
  const reviewDrafts = (id: string) => readDb().cerebroActions.filter((item) => item.borrowerLeadId === id && item.kind === "review_request_draft");

  it("takes only a plain https review link", () => {
    assert.equal(cleanReviewUrl("https://g.page/r/abc123/review"), "https://g.page/r/abc123/review");
    assert.equal(cleanReviewUrl("  "), null);
    assert.equal(cleanReviewUrl(null), null);
    assert.equal(cleanReviewUrl("http://g.page/r/abc"), undefined);
    assert.equal(cleanReviewUrl("javascript:alert(1)"), undefined);
    assert.equal(cleanReviewUrl("https://user:pass@example.com/"), undefined);
    assert.equal(cleanReviewUrl("not a link"), undefined);
  });

  it("drafts nothing when the officer has no review page", () => {
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_close_a", stage: "closed" }).ok, true);
    assert.equal(reviewDrafts("lead_close_a").length, 0);
  });

  it("saves the review page from the tracker settings and refuses a bad one", () => {
    const bad = updateTrackerSettings(viewer, { reviewUrl: "http://insecure.example" });
    assert.equal(bad.ok, false);
    const saved = updateTrackerSettings(viewer, { reviewUrl: "https://g.page/r/dana-reyes/review" });
    assert.ok(saved.ok);
    assert.equal(saved.ok && saved.settings.reviewUrl, "https://g.page/r/dana-reyes/review");
  });

  it("drafts one review request for the officer to approve when a loan moves to Closed", () => {
    assert.equal(updateTrackedBorrower(viewer, { leadId: "lead_close_b", stage: "closed" }).ok, true);
    const [draft] = reviewDrafts("lead_close_b");
    assert.ok(draft);
    assert.equal(draft.status, "awaiting_approval");
    assert.equal(draft.channel, "email");
    assert.match(draft.body, /^Hi Taylor,/);
    assert.match(draft.body, /https:\/\/g\.page\/r\/dana-reyes\/review/);
    assert.match(draft.body, /\nDana$/);
    assert.deepEqual(checkMarketingCompliance({ fields: { message: `${draft.subject}\n${draft.body}` }, nmlsId: officer.nmlsId }), []);
    assert.equal(cerebroSendsIt(draft), true, "approving it has Cerebro email it");

    // Moving it away and back to Closed doesn't draft a second one.
    updateTrackedBorrower(viewer, { leadId: "lead_close_b", stage: "clear_to_close" });
    updateTrackedBorrower(viewer, { leadId: "lead_close_b", stage: "closed" });
    assert.equal(reviewDrafts("lead_close_b").length, 1);
  });

  it("skips a borrower with no email", () => {
    updateTrackedBorrower(viewer, { leadId: "lead_close_no_email", stage: "closed" });
    assert.equal(reviewDrafts("lead_close_no_email").length, 0);
  });

  it("a review request written before automatic sending waits for the officer; a new one goes out on its own", () => {
    const db = readDb();
    const theLead = db.borrowerLeads.find((item) => item.id === "lead_close_b");
    const theOfficer = { ...officer, cerebroReplyMode: "live" as const };
    const noon = new Date("2026-12-21T20:00:00Z");
    // Written while review requests still waited for a click: that promise is kept.
    const old = { ...reviewDrafts("lead_close_b")[0], createdAt: "2026-12-03T20:00:00Z" };
    assert.equal(decideDispatch(old, theLead, theOfficer, db, noon).action, "skip");
    const approved = { ...old, status: "approved" as const, approvedAt: noon.toISOString() };
    const decision = decideDispatch(approved, theLead, theOfficer, db, noon);
    assert.equal(decision.action, "send");
    assert.equal(decision.action === "send" && decision.to, "taylor@borrower-mail.com");
    // Written since: the officer does nothing, even though the loan is Closed.
    const fresh = { ...old, createdAt: SELF_SEND_SINCE };
    const auto = decideDispatch(fresh, theLead, theOfficer, db, noon);
    assert.equal(auto.action, "send");
    assert.equal(auto.action === "send" && auto.sentWithoutReview, true);
    // An officer who asked to approve first still does.
    assert.equal(decideDispatch(fresh, theLead, { ...officer, cerebroReplyMode: "approve" as const }, db, noon).action, "skip");
  });
});
