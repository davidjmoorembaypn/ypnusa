import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-local-seo-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { readDb, writeDb } from "../db";
import { saveLocalListings } from "../local-listings";
import { analyzeWebsite } from "../website-seo/analyze";
import { saveWebsiteCheck } from "../website-seo/officer";
import type { LoanOfficerRecord } from "../types";
import { executeLocalSeoTool } from "./local-seo-tools";

const officer: LoanOfficerRecord = {
  ...readDb().loanOfficers[0],
  id: "acct_seo_officer",
  name: "Dana Reyes",
  email: "dana@lender.test",
  specialties: ["FHA"],
  weeklyWindows: [],
};
writeDb((db) => {
  db.loanOfficers.push({ ...officer, nmlsId: undefined, licenses: [], publicSlug: undefined, reviewUrl: undefined });
});
const ctx = { userId: officer.id, userEmail: officer.email, paidPlan: true };
const run = async (toolName: string, input: Record<string, unknown> = {}, context: Record<string, unknown> = ctx) =>
  JSON.parse(await executeLocalSeoTool({ toolName, input }, context));

const BARE_HTML = `<!doctype html><html><head><title>Home</title></head><body><p>Welcome</p></body></html>`;

describe("Cerebro's local SEO tools", () => {
  it("plans from the officer's real setup, Google profile first after the profile basics", async () => {
    const plan = await run("plan_local_seo");
    const steps = plan.steps.map((step: { step: string }) => step.step);
    assert.match(steps[0], /NMLS ID/);
    assert.match(steps[1], /Google Business Profile/);
    assert.ok(steps.some((step: string) => /Check your website/.test(step)));
    assert.ok(steps.some((step: string) => /review link/.test(step)));
    assert.ok(steps.some((step: string) => /Pick the ZIP code/.test(step)), "no ZIP code yet, so it asks for one");
    assert.equal(plan.websiteScore, null);
  });

  it("drops the steps that are done and focuses on a ZIP code they name", async () => {
    saveLocalListings(officer.id, { done: ["google", "bing"], address: { street: "1 Main St", city: "Visalia", state: "CA", zip: "93291" } });
    writeDb((db) => {
      const record = db.loanOfficers.find((item) => item.id === officer.id)!;
      record.reviewUrl = "https://g.page/r/dana/review";
      record.nmlsId = "123456";
      record.licenses = [{ state: "CA", type: "mlo" }];
    });
    const plan = await run("plan_local_seo", { zip: "93291" });
    const steps = plan.steps.map((step: { step: string }) => step.step).join("\n");
    assert.doesNotMatch(steps, /Claim and verify your Google Business Profile/);
    assert.doesNotMatch(steps, /review link/);
    assert.doesNotMatch(steps, /NMLS ID/);
    assert.match(steps, /Build a page for ZIP code 93291/);
    assert.doesNotMatch(steps, /Bing/, "a listing marked done is not asked for again");
    assert.equal(plan.listingsDone, 2);
  });

  it("asks for the website address when no check was saved", async () => {
    const result = await run("review_my_website");
    assert.equal(result.error, "no_check_yet");
  });

  it("reads the last saved website check, worst problems first", async () => {
    const report = analyzeWebsite({ requestedUrl: "https://dana.example/", finalUrl: "https://dana.example/", status: 200, headers: {}, html: BARE_HTML, context: { nmlsId: "123456", city: "Visalia", state: "CA" }, pageSpeed: null });
    saveWebsiteCheck(officer.id, { url: report.url, report });
    const result = await run("review_my_website");
    assert.equal(result.source, "last_saved_check");
    assert.equal(result.score, report.score);
    assert.ok(result.issues.length > 0 && result.issues.length <= 8);
    assert.equal(result.issues[0].status, "fail");
    const plan = await run("plan_local_seo");
    assert.equal(plan.websiteScore, report.score);
  });

  it("gives public ZIP code facts and refuses a bad ZIP code", async () => {
    const facts = await run("get_zip_market_facts", { zip: "93291" });
    assert.equal(facts.zip, "93291");
    assert.ok(facts.county, "a county for a real ZIP code");
    assert.match(facts.source, /Census/);
    assert.equal((await run("get_zip_market_facts", { zip: "abc" })).error, "invalid_zip");
  });

  it("does the listings for the officer: filled-in answers, owner-only steps, and ticks a site done", async () => {
    assert.equal((await run("get_listing_pack")).error, "profile_incomplete");
    const { draftOnboardingRecord } = await import("../agent-onboarding");
    const { saveAgentOnboarding } = await import("../db");
    const { officerSlug } = await import("../officer-profile");
    saveAgentOnboarding({
      ...draftOnboardingRecord(officer.id, officer.email),
      officerProfile: { fullName: "Dana Reyes", nmlsId: "123456", phone: "5595120372", slug: officerSlug("Dana Reyes", officer.id), updatedAt: "2026-12-05T00:00:00Z" },
    });
    // Google and Bing were marked done earlier in this file, so Apple is next.
    const next = await run("get_listing_pack");
    assert.equal(next.site, "apple");
    assert.ok(next.answers.some((field: { value: string }) => /NMLS #123456/.test(field.value)));
    assert.ok(next.officerDoesOnly.length > 0);
    assert.match(next.rule, /Never say you signed up/);
    const yelp = await run("get_listing_pack", { site: "yelp" });
    assert.equal(yelp.site, "yelp");
    const marked = await run("mark_listing_done", { site: "apple" });
    assert.equal(marked.ok, true);
    assert.equal(marked.progress.done, 3);
    assert.equal(marked.progress.next.site, "data-axle");
    assert.equal((await run("mark_listing_done", { site: "myspace" })).error, "unknown_site");
    const undone = await run("mark_listing_done", { site: "apple", done: false });
    assert.equal(undone.done, false);
  });

  it("needs a signed-in officer", async () => {
    assert.equal((await run("plan_local_seo", {}, {})).error, "not_signed_in");
    assert.equal((await run("review_my_website", {}, {})).error, "not_signed_in");
    assert.equal((await run("get_listing_pack", {}, {})).error, "not_signed_in");
    assert.equal((await run("mark_listing_done", { site: "google" }, {})).error, "not_signed_in");
  });
});
