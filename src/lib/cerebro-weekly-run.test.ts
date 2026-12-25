import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-weekly-run-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.CEREBRO_WEEKLY_RUN_ENABLED = "true";
after(() => {
  delete process.env.CEREBRO_WEEKLY_RUN_ENABLED;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

import { decideDispatch } from "./cerebro-dispatch";
import { cerebroSendsIt, queueViewFor } from "./cerebro-queue";
import { runCerebroWeeklyMarketing } from "./cerebro-weekly-run";
import { readDb, saveCerebroAction, writeDb } from "./db";
import type { LoanOfficerRecord } from "./types";

const officer: LoanOfficerRecord = {
  ...readDb().loanOfficers[0],
  id: "acct_weekly_officer",
  name: "Dana Reyes",
  email: "dana@lender.test",
  // Not the "123456" used in example text: a draft must carry this officer's own number.
  nmlsId: "445566",
  company: "Valley Home Loans",
  companyNmlsId: "778899",
  licenses: [{ state: "CA", type: "mlo" }],
  specialties: ["FHA"],
  weeklyWindows: [],
};
writeDb((db) => {
  db.loanOfficers.push({ ...officer, lastWeeklyRunOn: undefined });
  db.revenueSubscriptions.push({
    id: "sub_weekly",
    createdAt: "2026-11-01T00:00:00Z",
    startedAt: "2026-11-01T00:00:00Z",
    tier: "pro",
    status: "active",
    source: "stripe_webhook",
    ownerLoId: officer.id,
    ownerEmail: officer.email,
    claimedZips: ["93291"],
  });
});

const mine = () => readDb().cerebroActions.filter((action) => action.loId === officer.id);

describe("weekly marketing drafts", () => {
  it("queues a social post and an email as marketing copy, not as borrower messages", async () => {
    await runCerebroWeeklyMarketing(new Date("2026-12-07T16:00:00Z"));
    const drafts = mine();
    const social = drafts.find((action) => action.kind === "social_post_draft");
    const email = drafts.find((action) => action.kind === "marketing_email_draft");
    assert.ok(social, "a social post was drafted");
    assert.ok(email, "an email was drafted");
    assert.equal(social.channel, "social");
    assert.equal(cerebroSendsIt(social), false, "the officer posts it themselves");
    assert.equal(cerebroSendsIt(email), false, "the officer sends it themselves");
  });

  it("ends each draft with the officer's own disclosure lines, never the example text", () => {
    for (const draft of mine()) {
      assert.match(draft.body, /Dana Reyes, NMLS #445566/);
      assert.match(draft.body, /Valley Home Loans, NMLS #778899/);
      assert.match(draft.body, /Equal Housing Opportunity/);
      assert.doesNotMatch(draft.body, /for example|123456|Your name and NMLS ID/);
    }
  });

  it("shows them in approvals as the officer's marketing", () => {
    const view = queueViewFor(readDb().loanOfficers.find((item) => item.id === officer.id)!);
    const marketing = view.waiting.filter((item) => item.kind === "social_post_draft" || item.kind === "marketing_email_draft");
    assert.equal(marketing.length, 2);
    assert.ok(marketing.every((item) => item.borrower === "your marketing" && !item.cerebroSends));
  });

  it("never emails them, and shows an older weekly post queued as a first reply the same way", () => {
    saveCerebroAction({
      id: "act_legacy_weekly",
      createdAt: "2026-11-30T16:00:00Z",
      updatedAt: "2026-11-30T16:00:00Z",
      loId: officer.id,
      borrowerLeadId: "weekly-marketing-2026-W48",
      kind: "follow_up_draft",
      status: "approved",
      approvedAt: "2026-11-30T17:00:00Z",
      channel: "email",
      subject: "Buying a home this winter",
      body: "Thinking about buying? Here's where to start.",
      source: "follow_up_run",
    });
    const db = readDb();
    const stored = db.cerebroActions.find((action) => action.id === "act_legacy_weekly")!;
    assert.equal(decideDispatch(stored, undefined, officer, db, new Date()).action, "skip");
    for (const action of mine()) assert.equal(decideDispatch(action, undefined, officer, db, new Date()).action, "skip");
    assert.equal(cerebroSendsIt(stored), false);
  });

  it("leaves the social post to the social media plan when the officer has one, found by email", async () => {
    const week = new Date("2026-12-14T16:00:00Z");
    writeDb((db) => {
      db.accounts.push({ id: "acct_signin", email: officer.email, role: "mlo", createdAt: week.toISOString(), source: "email_signup" });
      db.officerSocialPlans.push({ userId: "acct_signin", createdAt: week.toISOString(), updatedAt: week.toISOString(), apps: ["facebook"], audience: "everyone", onCamera: false, block: 0, posts: ["home-folder"], done: {}, edits: {} });
    });
    await runCerebroWeeklyMarketing(week);
    const kinds = mine().filter((action) => action.createdAt === week.toISOString()).map((action) => action.kind);
    assert.deepEqual(kinds, ["marketing_email_draft"]);
  });
});
