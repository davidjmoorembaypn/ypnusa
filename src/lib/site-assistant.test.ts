import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOAN_OFFICER_CHALLENGE_QUESTION, LOAN_OFFICER_CHALLENGE_STARTERS, siteAssistantFor } from "./site-assistant";

describe("where the floating Cerebro appears", () => {
  it("is on loan-officer pages, with the homepage keeping its funnel name", () => {
    assert.deepEqual(siteAssistantFor("/"), { audience: "loan_officer", funnelSource: "homepage_floating_widget" });
    assert.deepEqual(siteAssistantFor("/pricing"), { audience: "loan_officer", funnelSource: "site_widget_pricing" });
    assert.equal(siteAssistantFor("/blog/some-post")?.audience, "loan_officer");
    assert.equal(siteAssistantFor("/features/branded-mlo-website")?.audience, "loan_officer");
  });

  it("greets borrowers on pages written for home buyers and homeowners", () => {
    for (const path of ["/mortgage-loans", "/mortgage-loans/fha", "/self-employed-mortgage/fresno-county", "/zip/93618", "/mortgage-broker/dinuba-ca", "/tools/home-equity"]) {
      assert.equal(siteAssistantFor(path)?.audience, "borrower", path);
    }
  });

  it("stays off the signed-in app, sign-in pages, embeds and officers' own pages", () => {
    for (const path of ["/dashboard", "/dashboard/leads", "/portal/appointments", "/admin", "/login", "/onboarding", "/billing", "/embed/cerebro", "/lo/jane-doe", "/agents/david-j-moore-mba", "/assistant", "/unsubscribe"]) {
      assert.equal(siteAssistantFor(path), null, path);
    }
  });

  it("greets in Spanish on the Spanish pages", () => {
    assert.deepEqual(siteAssistantFor("/es/zip/93291"), { audience: "borrower", funnelSource: "site_widget_es", pageLang: "es" });
    assert.equal(siteAssistantFor("/zip/93291")?.pageLang, undefined);
  });

  it("does not hide pages that merely start with the same letters", () => {
    assert.equal(siteAssistantFor("/loan-officers")?.audience, "loan_officer");
    assert.equal(siteAssistantFor("/toolsets")?.audience, "loan_officer");
    assert.equal(siteAssistantFor("/administration-guide")?.audience, "loan_officer");
  });
});

describe("the loan officer challenge question", () => {
  it("offers six distinct one-tap answers that fit the chat's message limit", () => {
    assert.match(LOAN_OFFICER_CHALLENGE_QUESTION, /biggest challenge/);
    assert.equal(LOAN_OFFICER_CHALLENGE_STARTERS.length, 6);
    assert.equal(new Set(LOAN_OFFICER_CHALLENGE_STARTERS).size, 6);
    for (const starter of LOAN_OFFICER_CHALLENGE_STARTERS) assert.ok(starter.length > 0 && starter.length <= 60, starter);
  });
});
