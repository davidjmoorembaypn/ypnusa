import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { PROBATE_DESCRIPTION, PROBATE_FAQS, PROBATE_PATH, PROBATE_REVIEWED_BY_DAVID, PROBATE_TITLE } from "../content/probate-guide";
import sitemap from "../app/sitemap";
import { DEMO_SCENARIOS } from "./demo-scenarios";
import { replyViolations, REPLY_RULES } from "./ai/reply-guard";
import { heirBuyout } from "./heir-buyout";

describe("heir buyout estimator", () => {
  it("splits equity equally and sizes the buyout loan", () => {
    assert.deepEqual(heirBuyout({ value: 600_000, mortgage: 150_000, heirs: 3, sellingCostPercent: 6 }), {
      equity: 450_000,
      share: 150_000,
      owedToOthers: 300_000,
      newLoan: 450_000,
      loanToValue: 75,
      saleShare: 138_000,
    });
  });

  it("gives no answer when there is nothing to divide", () => {
    const base = { value: 600_000, mortgage: 150_000, heirs: 3, sellingCostPercent: 6 };
    for (const bad of [{ value: 0 }, { mortgage: 600_000 }, { mortgage: 700_000 }, { heirs: 1 }, { heirs: 2.5 }, { value: NaN }, { mortgage: -1 }]) {
      assert.equal(heirBuyout({ ...base, ...bad }), null, JSON.stringify(bad));
    }
  });
});

describe("probate guide", () => {
  const page = fs.readFileSync("src/app/guides/probate-mortgage-lending-and-heir-transfers/page.tsx", "utf8");

  it("keeps the title and description inside search limits", () => {
    assert.ok(PROBATE_TITLE.length <= 60, String(PROBATE_TITLE.length));
    assert.ok(PROBATE_DESCRIPTION.length < 160, String(PROBATE_DESCRIPTION.length));
  });

  it("shows the same questions it puts in the structured data", () => {
    assert.ok(PROBATE_FAQS.length >= 6 && PROBATE_FAQS.length <= 8);
    assert.match(page, /faqJsonLd\(PROBATE_FAQS\)/);
    assert.match(page, /PROBATE_FAQS\.map/);
  });

  it("claims a review only behind the switch", () => {
    assert.match(page, /PROBATE_REVIEWED_BY_DAVID \? \(\s*<AuthorReviewerCard/);
    if (!PROBATE_REVIEWED_BY_DAVID) assert.doesNotMatch(page, /Reviewed by/);
  });

  it("is in the sitemap with the guides hub", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.ok(urls.includes(`https://ypnus.com${PROBATE_PATH}`));
    assert.ok(urls.includes("https://ypnus.com/guides"));
  });

  it("has a sibling buyout demo whose sample breaks none of Cerebro's rules", () => {
    const scenario = DEMO_SCENARIOS.find((item) => item.id === "heir");
    assert.equal(scenario?.label, "Inherited Home — Sibling Buyout");
    assert.ok(scenario?.sample);
    for (const text of [scenario.sample.reply, scenario.sample.followUp]) assert.deepEqual(replyViolations(text, REPLY_RULES), []);
  });
});
