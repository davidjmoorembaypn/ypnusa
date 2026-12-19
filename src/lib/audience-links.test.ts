import assert from "node:assert/strict";
import { test } from "node:test";
import { LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import { LOCAL_SEO_PROFILES } from "@/lib/local-seo";
import { borrowerPathFor, loanOfficerPathFor } from "./audience-links";

test("every borrower city page links to its loan officer page when one exists, and back", () => {
  for (const profile of LOCAL_SEO_PROFILES.filter((p) => p.kind === "city")) {
    const lo = loanOfficerPathFor(profile.city, profile.stateCode);
    if (!lo) continue;
    if (lo.startsWith("/territories/")) {
      assert.ok(borrowerPathFor(profile.city, profile.stateCode), profile.slug);
      continue;
    }
    const slug = lo.replace("/loan-officers/", "");
    const market = LOAN_OFFICER_MARKETS.find((m) => m.slug === slug)!;
    assert.equal(market.city, profile.city);
    assert.ok(borrowerPathFor(market.city, market.stateCode), profile.slug);
  }
});

test("Fresno's pages point at each other", () => {
  assert.equal(loanOfficerPathFor("Fresno", "CA"), "/territories/ca/fresno");
  assert.equal(borrowerPathFor("Fresno", "CA"), "/mortgage-broker/fresno-ca");
});

test("no link for a city without the other page", () => {
  assert.equal(loanOfficerPathFor("Nowhere", "ZZ"), null);
  assert.equal(borrowerPathFor("Nowhere", "ZZ"), null);
});
