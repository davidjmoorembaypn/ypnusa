import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AiProvider } from "../ai/provider";
import { analyzeWebsite, callsToAction, firstParagraph } from "./analyze";
import { acceptAiChanges, anotherVersion, applyChanges, reviewSite, ruleChanges, storedReview, validRewrite } from "./autopilot-review";

const ctx = { fullName: "Dana Reyes", nmlsId: "123456", phone: "5595120372", city: "Visalia", state: "CA" };

const WEAK_HTML = `<!doctype html><html><head><title>Home</title></head><body>
<h1>Welcome</h1><p>We are glad you stopped by our website today. Please look around and reach out anytime.</p>
<a class="btn" href="/contact">Contact</a></body></html>`;

const STRONG_HTML = `<!doctype html><html lang="en"><head>
<title>Visalia Mortgage Loan Officer | Dana Reyes</title>
<meta name="description" content="Dana Reyes helps home buyers and homeowners in Visalia, CA with purchase and refinance loans. Call to talk about your goals today.">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head><body>
<h1>Mortgage Loan Officer in Visalia, CA</h1>
<p>Dana Reyes helps home buyers and homeowners in Visalia and nearby towns with purchase and refinance loans, with clear answers at every step.</p>
<button>Start My Home Loan</button>
<a href="tel:+15595120372">(559) 512-0372</a>
<footer>Dana Reyes, NMLS #123456. Equal Housing Opportunity.</footer>
</body></html>`;

function report(html: string) {
  return analyzeWebsite({ requestedUrl: "https://dana.example/", finalUrl: "https://dana.example/", status: 200, headers: {}, html, context: ctx, pageSpeed: null });
}

function fakeProvider(text: string, calls: { system?: string; thinking?: string }[] = []): AiProvider {
  return {
    name: "fake",
    async generate(request) {
      calls.push({ system: request.system, thinking: request.thinking });
      return { text, toolCalls: [], stopReason: "end" };
    },
  } as AiProvider;
}

describe("Website Autopilot site review", () => {
  it("reads the page's real headline, opening paragraph and button", () => {
    const page = report(WEAK_HTML).page!;
    assert.equal(page.h1, "Welcome");
    assert.match(page.intro ?? "", /glad you stopped by/);
    assert.deepEqual(page.ctas, ["Contact"]);
    assert.equal(firstParagraph("<body><p>Short.</p></body>"), undefined);
    assert.deepEqual(callsToAction("<body><button>Get Started</button><a href='/x'>About our long history of service here</a></body>"), ["Get Started"]);
  });

  it("without AI, rewrites only the weak parts, with the real current wording as the before", () => {
    const weak = ruleChanges(report(WEAK_HTML), ctx);
    const areas = weak.map((change) => change.area);
    assert.ok(areas.includes("title"));
    assert.equal(weak.find((change) => change.area === "title")?.before, "Home");
    assert.equal(areas.includes("h1"), false, "the check passes the headline, so the rules leave it alone");
    for (const change of weak) assert.ok(validRewrite(change.area, change.after, ctx.nmlsId), `${change.area} passes its checks`);
    assert.equal(ruleChanges(report(STRONG_HTML), ctx).filter((change) => change.area === "title" || change.area === "h1").length, 0, "a good title and headline are left alone");
  });

  it("uses Cerebro on the deeper-thinking model and keeps only rewrites that pass", async () => {
    const calls: { system?: string; thinking?: string }[] = [];
    const ai = JSON.stringify({
      summary: "This page says almost nothing about who Dana helps or where. Fix the title and headline first; the rest can wait.",
      keep: ["The page loads securely and works on phones."],
      changes: [
        { area: "h1", impact: "high", after: "Home Loans in Visalia With Dana Reyes", why: "Says what Dana does and where, instead of a generic welcome." },
        { area: "title", impact: "high", after: "Lowest rates in Visalia, guaranteed", why: "Bad copy that must be dropped." },
        { area: "cta", impact: "medium", after: "Talk With Dana About Your Loan", why: "Tells visitors what happens when they click." },
        { area: "h1", impact: "low", after: "Duplicate headline for the same area", why: "Second one for the same area is ignored." },
      ],
    });
    const review = await reviewSite({ report: report(WEAK_HTML), context: ctx, provider: fakeProvider(`Here you go:\n${ai}`, calls) });
    assert.equal(calls[0].thinking, "deep");
    assert.match(calls[0].system ?? "", /Main headline: Welcome/);
    assert.equal(review.source, "cerebro");
    assert.match(review.summary, /almost nothing/);
    const h1 = review.changes.find((change) => change.area === "h1")!;
    assert.equal(h1.after, "Home Loans in Visalia With Dana Reyes");
    assert.equal(h1.before, "Welcome");
    const title = review.changes.find((change) => change.area === "title")!;
    assert.doesNotMatch(title.after, /lowest|guarantee/i, "the non-compliant rewrite is replaced by the rule one");
    assert.equal(review.changes.find((change) => change.area === "cta")?.before, "Contact");
    assert.equal(review.changes.filter((change) => change.area === "h1").length, 1);
    assert.ok(review.changes.length <= 5);
    const preview = applyChanges(review.current, review.changes);
    assert.equal(preview.h1, "Home Loans in Visalia With Dana Reyes");
    assert.equal(review.current.h1, "Welcome", "the before stays as the page is");
  });

  it("says a strong page is in good shape and doesn't invent changes", async () => {
    const review = await reviewSite({ report: report(STRONG_HTML), context: ctx, provider: null });
    assert.equal(review.source, "rule");
    assert.ok(review.keep.length > 0);
    assert.equal(review.changes.some((change) => change.area === "title" || change.area === "h1"), false);
  });

  it("falls back to rule rewrites when Cerebro's answer isn't usable", async () => {
    const review = await reviewSite({ report: report(WEAK_HTML), context: ctx, provider: fakeProvider("Sorry, I can't.") });
    assert.equal(review.source, "rule");
    assert.ok(review.changes.length > 0);
  });

  it("drops rewrites with links, a wrong NMLS number or the wrong length", () => {
    const changes = acceptAiChanges(
      [
        { area: "title", after: "See https://dana.example for loans", why: "x link" },
        { area: "description", after: "Too short", why: "short" },
        { area: "cta", after: "Call NMLS #999999 now", why: "number" },
        { area: "bogus", after: "Whatever text goes here", why: "unknown" },
      ],
      report(WEAK_HTML),
      ctx,
    );
    assert.equal(changes.length, 0);
  });

  it("writes other versions that differ from what's there and from what was shown", async () => {
    const versions = await anotherVersion({
      area: "h1",
      report: report(WEAK_HTML),
      context: ctx,
      provider: fakeProvider("Home Loans in Visalia With Dana Reyes\nWelcome\nVisalia Home Loans, Explained Clearly"),
      avoid: ["Home Loans in Visalia With Dana Reyes"],
    });
    assert.deepEqual(versions, ["Visalia Home Loans, Explained Clearly"]);
    const fallback = await anotherVersion({ area: "cta", report: report(WEAK_HTML), context: ctx, provider: null });
    assert.ok(fallback.length > 0 && !fallback.includes("Contact"));
  });
  it("never offers a rule rewrite that a save would refuse", () => {
    const risky = { ...ctx, company: "Best Rates Mortgage" };
    for (const change of ruleChanges(report(WEAK_HTML), risky)) {
      assert.ok(validRewrite(change.area, change.after, risky.nmlsId), `${change.area}: ${change.after}`);
    }
  });

  it("opens a saved review only for the page that was checked", async () => {
    const r = report(WEAK_HTML);
    const review = await reviewSite({ report: r, context: ctx, provider: null });
    const record = { userId: "u", url: "https://dana.example/", score: r.score, checkedAt: "2026-12-05T00:00:00Z", report: r, autopilotReview: review };
    assert.equal(storedReview(record)?.url, "https://dana.example/");
    const other = analyzeWebsite({ requestedUrl: "https://other.example/", finalUrl: "https://other.example/", status: 200, headers: {}, html: WEAK_HTML, context: ctx, pageSpeed: null });
    assert.equal(storedReview({ ...record, url: "https://other.example/", report: other }), null);
    assert.equal(storedReview({ ...record, autopilotReview: undefined }), null);
  });
});
