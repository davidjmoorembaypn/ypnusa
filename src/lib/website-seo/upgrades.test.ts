import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-website-seo-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.SESSION_SECRET = "test-secret-for-website-seo";

import type { AiGenerateRequest, AiProvider } from "../ai/provider";
import { readDb, writeDb } from "../db";
import type { SendEmailInput } from "../email";
import { analyzeWebsite, type OfficerSiteContext, type SeoReport } from "./analyze";
import { cleanCompetitorUrls, compareReports, compareWithCompetitors, competitorSearchUrl } from "./competitors";
import { fixItForMe, FixUnavailableError, validateAiFix } from "./fix-it";
import {
  dueMonthlyCheck,
  monthlyUnsubscribeUrl,
  renderMonthlyEmail,
  runDueMonthlyWebsiteChecks,
  unsubscribeMonthlyCheck,
} from "./monthly";
import { readLastWebsiteCheck, saveWebsiteCheck, updateWebsiteCheck } from "./officer";
import { clearWebsiteCheckCache, robotsDisallowsChecker } from "./run";
import type { SafeResponse, safeFetch } from "./safe-fetch";

const CTX: OfficerSiteContext = { fullName: "Maria Lopez", nmlsId: "123456", phone: "5595551234", company: "Valley Home Loans", city: "Fresno", state: "CA" };

const GOOD = `<html><head><title>Maria Lopez | Mortgage Loan Officer in Fresno, CA</title>
<meta name="description" content="Maria Lopez is a mortgage loan officer in Fresno, CA helping home buyers and homeowners with purchase and refinance loans.">
<meta name="viewport" content="width=device-width"><link rel="canonical" href="https://good.com/">
<script type="application/ld+json">{"@type":"FinancialService"}</script></head>
<body><h1>Mortgage loan officer in Fresno</h1><p>${"Home buyers in Fresno get help here. ".repeat(60)}</p>
<a href="tel:+15595551234">(559) 555-1234</a><footer>NMLS #123456 Equal Housing Opportunity</footer></body></html>`;
const BARE = `<html><head><title>Home</title></head><body><h1>Welcome</h1><p>Hello.</p></body></html>`;

function report(html: string, url = "https://mine.com/", ctx: OfficerSiteContext = CTX): SeoReport {
  return analyzeWebsite({ requestedUrl: url, finalUrl: url, status: 200, headers: {}, html, context: ctx, pageSpeed: { score: 90 } });
}

function fakeProvider(replies: string[]): AiProvider & { calls: AiGenerateRequest[] } {
  const calls: AiGenerateRequest[] = [];
  return {
    name: "fake",
    calls,
    async generate(request) {
      calls.push(request);
      return { text: replies.shift() ?? "", toolCalls: [], stopReason: "end" };
    },
  };
}

describe("fix it for me", () => {
  it("uses Cerebro's titles when they pass the length and advertising checks", async () => {
    const provider = fakeProvider([
      "1. Maria Lopez | Mortgage Loan Officer in Fresno, CA\n2. Fresno Home Loans with Maria Lopez\n3. Too short",
    ]);
    const fix = await fixItForMe({ checkId: "title", report: report(BARE), context: CTX, provider });
    assert.equal(fix.source, "cerebro");
    assert.deepEqual(fix.options.map((o) => o.code), ["Maria Lopez | Mortgage Loan Officer in Fresno, CA", "Fresno Home Loans with Maria Lopez"]);
    assert.match(provider.calls[0].system, /no interest rates/i);
    assert.match(provider.calls[0].system, /Title: Home/);
  });

  it("sends a draft back once with the problems, then falls back to the rule-built fix", async () => {
    const provider = fakeProvider([
      "Lowest rates in Fresno guaranteed, call Maria today!",
      "Get 3.5% down with Maria Lopez, Fresno's best rates guaranteed for you now",
    ]);
    const fix = await fixItForMe({ checkId: "title", report: report(BARE), context: CTX, provider });
    assert.equal(provider.calls.length, 2);
    assert.match(provider.calls[1].messages[0].content, /fix these problems/);
    assert.equal(fix.source, "rule");
    assert.match(fix.options[0].code, /Maria Lopez \| Mortgage Loan Officer in Fresno, CA/);
  });

  it("builds FAQ answers and valid FAQPage code", async () => {
    const text = [1, 2, 3, 4, 5].map((n) => `Q: Question number ${n} about buying a home?\nA: An honest answer about home loans in Fresno, number ${n}.`).join("\n\n");
    const fix = await fixItForMe({ checkId: "faq", report: report(BARE), context: CTX, provider: fakeProvider([text]) });
    assert.equal(fix.source, "cerebro");
    const code = fix.options[1].code;
    const json = JSON.parse(code.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, ""));
    assert.equal(json["@type"], "FAQPage");
    assert.equal(json.mainEntity.length, 5);
  });

  it("builds code fixes by rule and works with no AI set up", async () => {
    const schema = await fixItForMe({ checkId: "schema", report: report(BARE), context: CTX, provider: null });
    assert.equal(schema.source, "rule");
    assert.match(schema.options[0].code, /"FinancialService"/);
    const faq = await fixItForMe({ checkId: "faq", report: report(BARE), context: CTX, provider: null });
    assert.doesNotMatch(faq.options[0].code, /\d+(\.\d+)?\s?%|guarantee/i);
  });

  it("says what's missing when the profile has no details", async () => {
    await assert.rejects(fixItForMe({ checkId: "schema", report: report(BARE), context: {}, provider: null }), FixUnavailableError);
    await assert.rejects(fixItForMe({ checkId: "https", report: report(BARE), context: CTX, provider: null }), FixUnavailableError);
  });

  it("refuses any NMLS number Cerebro writes itself", () => {
    const checked = validateAiFix("description", "Maria Lopez, NMLS #999999, helps home buyers in Fresno, CA with purchase and refinance loans. Call today to talk.", "123456");
    assert.ok(checked.problems.length > 0);
  });
});

describe("competitor check", () => {
  it("keeps up to 3 loan officer sites and drops directories and the officer's own site", () => {
    const { urls, rejected } = cleanCompetitorUrls(
      ["zillow.com/agent", "mine.com", "https://www.rival-one.com/about", "rival-one.com", "rival2.net", "rival3.org", "rival4.com", "10.0.0.1"],
      "https://mine.com/",
    );
    assert.deepEqual(urls, ["https://www.rival-one.com/", "https://rival2.net/", "https://rival3.org/"]);
    assert.ok(rejected.includes("zillow.com/agent"));
    assert.ok(rejected.includes("mine.com"));
  });

  it("opens the Google search for the officer's city", () => {
    assert.equal(competitorSearchUrl("Fresno", "CA"), "https://www.google.com/search?q=mortgage%20loan%20officer%20Fresno%2C%20CA");
  });

  it("lists what a competitor does better", () => {
    const better = compareReports(report(BARE), report(GOOD, "https://good.com/"));
    const ids = better.map((b) => b.id);
    assert.ok(ids.includes("schema"));
    assert.ok(ids.includes("nmls"));
    assert.ok(!ids.includes("speed"));
  });

  it("checks competitors politely and skips a site whose robots.txt says no", async () => {
    clearWebsiteCheckCache();
    const fetched: string[] = [];
    const fetchPage: typeof safeFetch = async (input): Promise<SafeResponse> => {
      const url = String(input);
      fetched.push(url);
      return { url: "https://good.com/", status: 200, headers: { "content-type": "text/html" }, body: GOOD, chain: [url], ms: 300 };
    };
    const result = await compareWithCompetitors(report(BARE), ["https://good.com/", "https://private.com/"], { city: "Fresno", state: "CA" }, {
      fetchPage,
      robotsAllowed: async (url) => !url.includes("private"),
    });
    assert.equal(result.competitors[0].score !== null, true);
    assert.equal(result.competitors[1].score, null);
    assert.match(result.competitors[1].error ?? "", /asks automated tools/);
    assert.ok(result.topGaps.some((g) => g.id === "schema"));
    assert.ok(!fetched.some((u) => u.includes("private")));
  });

  it("reads robots.txt rules for our checker and for everyone", () => {
    assert.equal(robotsDisallowsChecker("User-agent: *\nDisallow: /"), true);
    assert.equal(robotsDisallowsChecker("User-agent: *\nDisallow: /private"), false);
    assert.equal(robotsDisallowsChecker("User-agent: YPNUSA-SiteCheck\nDisallow: /\n\nUser-agent: *\nDisallow:"), true);
    assert.equal(robotsDisallowsChecker("User-agent: YPNUSA-SiteCheck\nDisallow:\n\nUser-agent: *\nDisallow: /"), false);
  });
});

describe("monthly re-check", () => {
  beforeEach(() => {
    writeDb((db) => {
      db.websiteSeoChecks = [];
    });
    clearWebsiteCheckCache();
  });

  it("saves the settings across checks and remembers the previous score", () => {
    const first = saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(BARE), email: "lo@example.com" }, "2026-10-01T16:00:00.000Z");
    assert.equal(first.monthlyEmail, true);
    assert.ok(first.monthlyId);
    updateWebsiteCheck("u1", { competitorUrls: ["https://rival.com/"] });
    const second = saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(GOOD) }, "2026-10-02T16:00:00.000Z");
    assert.equal(second.previousScore, first.score);
    assert.equal(second.monthlyId, first.monthlyId);
    assert.equal(second.email, "lo@example.com");
    assert.deepEqual(second.competitorUrls, ["https://rival.com/"]);
  });

  it("finds sites due after 30 days and skips those turned off", () => {
    saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(BARE), email: "lo@example.com" }, "2026-10-01T16:00:00.000Z");
    saveWebsiteCheck("u2", { url: "https://other.com/", report: report(BARE), email: "two@example.com" }, "2026-11-20T16:00:00.000Z");
    assert.equal(dueMonthlyCheck(new Date("2026-10-20T16:00:00Z")), null);
    assert.equal(dueMonthlyCheck(new Date("2026-11-01T16:00:00Z"))?.userId, "u1");
    updateWebsiteCheck("u1", { monthlyEmail: false });
    assert.equal(dueMonthlyCheck(new Date("2026-11-01T16:00:00Z")), null);
  });

  it("re-checks one due site, saves it and emails the score change with an unsubscribe link", async () => {
    saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(BARE), email: "lo@example.com" }, "2026-10-01T16:00:00.000Z");
    const sent: SendEmailInput[] = [];
    const fetchPage: typeof safeFetch = async (input): Promise<SafeResponse> => {
      const url = String(input);
      if (url.endsWith("robots.txt") || url.includes("sitemap")) return { url, status: 404, headers: {}, body: "", chain: [url], ms: 1 };
      return { url: "https://mine.com/", status: 200, headers: { "content-type": "text/html" }, body: GOOD, chain: [url], ms: 200 };
    };
    // 9 AM Pacific.
    const count = await runDueMonthlyWebsiteChecks(new Date("2026-11-02T17:00:00Z"), async (input) => {
      sent.push(input);
      return { sent: true };
    }, { fetchPage, pageSpeed: async () => null });
    assert.equal(count, 1);
    assert.equal(sent[0].to, "lo@example.com");
    assert.match(sent[0].subject, /up \d+ points/);
    assert.match(sent[0].html, /Stop these emails/);
    assert.match(sent[0].headers?.["List-Unsubscribe"] ?? "", /\/api\/unsubscribe\?s=/);
    const saved = readLastWebsiteCheck("u1")!;
    assert.ok(saved.score > (saved.previousScore ?? 100));
    assert.equal(saved.lastMonthlyAt, "2026-11-02T17:00:00.000Z");
    // Not due again right away.
    assert.equal(await runDueMonthlyWebsiteChecks(new Date("2026-11-02T17:05:00Z"), async () => ({ sent: true }), { fetchPage }), 0);
  });

  it("sends nothing outside 8 AM to 6 PM Pacific", async () => {
    saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(BARE), email: "lo@example.com" }, "2026-10-01T16:00:00.000Z");
    // 2 AM Pacific.
    assert.equal(await runDueMonthlyWebsiteChecks(new Date("2026-11-02T10:00:00Z"), async () => ({ sent: true })), 0);
  });

  it("unsubscribes with the signed link and refuses a bad one", () => {
    const record = saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(BARE), email: "lo@example.com" });
    const link = new URL(monthlyUnsubscribeUrl(record.monthlyId!));
    assert.equal(unsubscribeMonthlyCheck(record.monthlyId!, "wrong"), "invalid");
    assert.equal(unsubscribeMonthlyCheck(link.searchParams.get("s")!, link.searchParams.get("t")!), "unsubscribed");
    assert.equal(readDb().websiteSeoChecks[0].monthlyEmail, false);
  });

  it("writes the email in plain words", () => {
    const record = saveWebsiteCheck("u1", { url: "https://mine.com/", report: report(BARE), email: "lo@example.com" });
    const email = renderMonthlyEmail({ record, before: report(BARE), after: report(GOOD) });
    assert.match(email.html, /Fixed since last month/);
    assert.match(email.html, /\/dashboard\/website-seo/);
  });
});
