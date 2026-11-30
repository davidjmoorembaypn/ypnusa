import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { siteAssistantFor } from "./site-assistant";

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

  it("does not hide pages that merely start with the same letters", () => {
    assert.equal(siteAssistantFor("/loan-officers")?.audience, "loan_officer");
    assert.equal(siteAssistantFor("/toolsets")?.audience, "loan_officer");
    assert.equal(siteAssistantFor("/administration-guide")?.audience, "loan_officer");
  });
});
