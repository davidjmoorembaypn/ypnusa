import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkMarketingCompliance } from "./ai/marketing-compliance";
import { GBP_POST_MAX } from "./gbp-kit";
import { WEEKLY_COPY, weeklyCopyFor } from "./weekly-copy";

describe("weekly marketing copy", () => {
  it("passes the advertising checks in every piece, with no figure, dash or old name", () => {
    for (const copy of WEEKLY_COPY) {
      const pieces = { google: copy.google, social: copy.social, subject: copy.email.subject, email: copy.email.body };
      assert.deepEqual(checkMarketingCompliance({ fields: pieces }), [], copy.id);
      for (const [name, text] of Object.entries(pieces)) assert.doesNotMatch(text, /[—–$%]|\brates?\b|guarantee|Young Professional/i, `${copy.id} ${name}`);
      assert.ok(copy.google.length < GBP_POST_MAX - 400, `${copy.id} leaves room for disclosures`);
    }
    assert.equal(new Set(WEEKLY_COPY.map((copy) => copy.id)).size, WEEKLY_COPY.length);
  });

  it("gives one officer a new topic every week for a quarter, across new year", () => {
    const start = Date.parse("2026-11-02T18:00:00Z");
    const topics = Array.from({ length: WEEKLY_COPY.length }, (_, week) => weeklyCopyFor("acct_a", new Date(start + week * 7 * 86_400_000)).id);
    assert.equal(new Set(topics).size, WEEKLY_COPY.length);
  });

  it("keeps the same topic all week", () => {
    assert.equal(weeklyCopyFor("acct_a", new Date("2026-12-21T18:00:00Z")).id, weeklyCopyFor("acct_a", new Date("2026-12-26T18:00:00Z")).id);
  });
});
