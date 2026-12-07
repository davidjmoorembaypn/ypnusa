import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-visibility-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("Local Visibility Score", async () => {
  const { computeVisibilityScore } = await import("./visibility-score");
  const { writeDb } = await import("./db");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  const { officerSlug } = await import("./officer-profile");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("starts at 0% and never scores coming-soon steps", () => {
    const score = computeVisibilityScore({ userId: "acct_new", email: "new@example.com" });
    assert.equal(score.percent, 0);
    assert.ok(score.steps.some((step) => step.comingSoon));
    assert.equal(score.totalCount, score.steps.filter((step) => !step.comingSoon).length);
  });

  it("counts a paid ZIP code lock and a Cerebro-drafted Google Business Profile", () => {
    writeDb((db) => {
      db.revenueSubscriptions.push({
        id: "sub_1",
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        tier: "growth",
        status: "active",
        source: "stripe_webhook",
        ownerEmail: "lo@example.com",
        claimedZips: ["93720"],
      });
    });
    const before = computeVisibilityScore({ userId: "acct_lo", email: "lo@example.com" });
    assert.equal(before.steps.find((step) => step.id === "zip")?.done, true);
    const gbpPrompt = before.steps.find((step) => step.id === "gbp-draft")!.cerebroPrompt!;
    writeDb((db) => {
      db.chatSessions.push({
        id: "chat_1",
        mode: "mlo_dashboard",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        userId: "acct_lo",
        messages: [{ id: "m1", role: "user", content: gbpPrompt, createdAt: new Date().toISOString() }],
        capturedFields: {},
        status: "active",
      });
    });
    const afterAsk = computeVisibilityScore({ userId: "acct_lo", email: "lo@example.com" });
    assert.equal(afterAsk.steps.find((step) => step.id === "gbp-draft")?.done, true);
    assert.equal(afterAsk.steps.find((step) => step.id === "cerebro")?.done, true);
    assert.ok(afterAsk.percent > before.percent);
  });

  it("completes the profile step with name, NMLS ID, phone and photo, and scores the live borrower page", () => {
    const now = new Date().toISOString();
    const before = computeVisibilityScore({ userId: "acct_lo", email: "lo@example.com" });
    const profileStep = before.steps.find((step) => step.id === "profile");
    const pageStep = before.steps.find((step) => step.id === "borrower-page");
    assert.equal(profileStep?.done, false);
    assert.equal(profileStep?.href, "/onboarding?step=profile");
    assert.equal(pageStep?.done, false);
    assert.equal(pageStep?.comingSoon, undefined, "the borrower page is a live, scored step");

    writeDb((db) => {
      db.agentOnboarding.push({
        ...draftOnboardingRecord("acct_lo", "lo@example.com", now),
        officerProfile: {
          fullName: "Lena Officer",
          nmlsId: "1234567",
          phone: "5595550100",
          slug: officerSlug("Lena Officer", "acct_lo"),
          updatedAt: now,
        },
      });
    });
    const withProfile = computeVisibilityScore({ userId: "acct_lo", email: "lo@example.com" });
    assert.equal(withProfile.steps.find((step) => step.id === "profile")?.done, false, "a photo is still needed");
    assert.equal(withProfile.steps.find((step) => step.id === "borrower-page")?.done, true);
    assert.match(withProfile.steps.find((step) => step.id === "borrower-page")?.label ?? "", /live/);

    writeDb((db) => {
      db.agentOnboarding[0].officerPhoto = { ext: "jpg", bytes: 10, updatedAt: now };
    });
    const complete = computeVisibilityScore({ userId: "acct_lo", email: "lo@example.com" });
    assert.equal(complete.steps.find((step) => step.id === "profile")?.done, true);
    assert.ok(complete.percent > withProfile.percent);
  });
  it("keeps credit for the old review ask and weights reviews above a 1-point step", () => {
    const now = new Date().toISOString();
    const before = computeVisibilityScore({ userId: "acct_rev", email: "rev@example.com" });
    const reviews = before.steps.find((step) => step.id === "reviews")!;
    assert.equal(reviews.weight, 3);
    assert.match(reviews.label, /20\+ Google reviews/);
    writeDb((db) => {
      db.chatSessions.push({
        id: "chat_rev",
        mode: "mlo_dashboard",
        createdAt: now,
        updatedAt: now,
        userId: "acct_rev",
        messages: [
          { id: "m1", role: "user", content: "Write a short, compliant text and email asking past clients for a Google review.", createdAt: now },
        ],
        capturedFields: {},
        status: "active",
      });
    });
    const afterAsk = computeVisibilityScore({ userId: "acct_rev", email: "rev@example.com" });
    assert.equal(afterAsk.steps.find((step) => step.id === "reviews")?.done, true, "the earlier wording still counts");
    const total = afterAsk.steps.filter((step) => !step.comingSoon).reduce((sum, step) => sum + (step.weight ?? 1), 0);
    // reviews (3) + the "asked Cerebro" step (1)
    assert.equal(afterAsk.percent, Math.round((4 / total) * 100));
  });
  it("counts the free listings step only once every free site is marked done", async () => {
    const { LISTING_SITES, saveLocalListings } = await import("./local-listings");
    const step = () =>
      computeVisibilityScore({ userId: "acct_list", email: "list@example.com" }).steps.find((item) => item.id === "free-listings")!;
    assert.equal(step().done, false);
    assert.equal(step().href, "/dashboard/listings");
    saveLocalListings("acct_list", { done: ["google", "bing"] });
    assert.equal(step().done, false);
    assert.match(step().label, new RegExp(`2 of ${LISTING_SITES.length} done`));
    saveLocalListings("acct_list", { done: LISTING_SITES.map((site) => site.id) });
    assert.equal(step().done, true);
  });

  it("puts every step in a checklist stage and counts a website SEO check at 80+", async () => {
    const { VISIBILITY_PHASES, WEBSITE_SEO_GOOD_SCORE } = await import("./visibility-score");
    const phaseIds = new Set(VISIBILITY_PHASES.map((phase) => phase.id));
    const before = computeVisibilityScore({ userId: "acct_seo", email: "seo@example.com" });
    for (const step of before.steps) assert.ok(phaseIds.has(step.phase), `${step.id} has a known stage`);
    assert.equal(before.steps.find((step) => step.id === "website-seo")?.done, false);
    const check = (score: number) =>
      writeDb((db) => {
        db.websiteSeoChecks = db.websiteSeoChecks.filter((record) => record.userId !== "acct_seo");
        db.websiteSeoChecks.push({ userId: "acct_seo", url: "https://example.com", score, checkedAt: new Date().toISOString(), report: {} } as never);
      });
    check(WEBSITE_SEO_GOOD_SCORE - 10);
    const low = computeVisibilityScore({ userId: "acct_seo", email: "seo@example.com" });
    assert.equal(low.steps.find((step) => step.id === "website-seo")?.done, false);
    assert.match(low.steps.find((step) => step.id === "website-seo")!.label, /now 70\/100/);
    check(WEBSITE_SEO_GOOD_SCORE);
    const good = computeVisibilityScore({ userId: "acct_seo", email: "seo@example.com" });
    assert.equal(good.steps.find((step) => step.id === "website-seo")?.done, true);
    assert.ok(good.percent > low.percent);
  });
});
