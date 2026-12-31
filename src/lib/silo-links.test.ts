import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { audienceOf, rewriteCrossSiloLinks, siloSafeHref } from "@/lib/silo-links";
import { borrowerStep, isHomeownerPath } from "@/lib/cta/next-steps";

describe("audience silos", () => {
  it("sorts pages by who they are written for", () => {
    for (const p of ["/markets/city/fresno-ca", "/zip/93722", "/mortgage-loans/fha", "/self-employed-mortgage", "/tools/bank-statement-income-calculator", "/tools/short-term-rental-calculator", "/mortgage-payment-calculator", "/tools/equity"])
      assert.equal(audienceOf(p), "homeowner", p);
    for (const p of ["/markets/california", "/markets/metro/fresno-ca", "/loan-types/fha-loan-leads", "/blog/x", "/pricing", "/check-zip"])
      assert.equal(audienceOf(p), "loan-officer", p);
  });

  it("homeowner pages never keep links to plans, Cerebro, features or other loan officer pages", () => {
    for (const href of ["/pricing", "/cerebro", "/features/x", "/check-zip", "/claim-territory", "/blog/x", "/markets/texas"])
      assert.equal(siloSafeHref(href, "homeowner"), null, href);
    assert.equal(siloSafeHref("/mortgage-loans/va", "homeowner"), "/mortgage-loans/va");
    assert.equal(siloSafeHref("/embed/intake?funnelSource=x", "homeowner"), "/embed/intake?funnelSource=x");
  });

  it("loan officer pages point to the loan officer page on the same subject", () => {
    assert.equal(siloSafeHref("/mortgage-loans/fha", "loan-officer"), "/loan-types/fha-loan-leads");
    assert.equal(siloSafeHref("https://ypnus.com/mortgage-loans/", "loan-officer"), "/loan-types");
    assert.equal(siloSafeHref("/zip/93722", "loan-officer"), "/claim-territory?zip=93722");
    assert.equal(siloSafeHref("/markets/city/fresno-ca", "loan-officer"), "/territories/ca/fresno");
    assert.equal(siloSafeHref("/tools/equity", "loan-officer"), null);
    assert.equal(siloSafeHref("https://example.com/x", "loan-officer"), "https://example.com/x");
    assert.equal(siloSafeHref("#faq", "loan-officer"), "#faq");
  });

  it("rewrites imported HTML and keeps the text of dropped links", () => {
    const html = '<p>See <a href="/mortgage-loans/va" class="x">VA loans</a> and <a href="/tools/equity">the equity tool</a>.</p>';
    assert.equal(rewriteCrossSiloLinks(html, "loan-officer"), '<p>See <a href="/loan-types/va-loan-leads" class="x">VA loans</a> and the equity tool.</p>');
    assert.equal(rewriteCrossSiloLinks('<a href="/pricing">Plans</a>', "homeowner"), "Plans");
  });

  it("the borrower step goes to the intake with a valid funnel source", () => {
    const step = borrowerStep("mortgage-payment-calculator");
    assert.match(step.primary.href, /^\/embed\/intake\?funnelSource=[A-Za-z0-9_-]{1,64}$/);
    assert.ok(!step.secondary);
    assert.ok(isHomeownerPath("/markets/city"));
  });
});
