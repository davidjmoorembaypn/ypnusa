import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import sitemap from "@/app/sitemap";
import { CITY_EXTRA_HMDA } from "@/content/city-markets-data";
import { CITY_MARKETS, CITY_MARKET_FUNNEL_SOURCE, CITY_MARKET_HUB_PATH, CITY_MARKET_INTAKE_HREF, cityMarketPath, cityMarketsForState } from "@/content/city-markets";
import { parseFunnelSourceParam } from "@/lib/local-seo";
import { CITY_UNIQUENESS_THRESHOLD, cityMarketModel, cityMarketText, cityMaxSimilarity, isCityMarketIndexable } from "./city-market";

/** Language a homebuyer page must never use: rate quotes, approval promises, pressure. */
const FORBIDDEN = [/\b(apr|interest rate of)\b/i, /\bguarantee/i, /pre-?approved in/i, /you(?:'ll| will) (?:be approved|qualify)/i, /no credit check/i, /\b(act now|limited[\s-]time|lowest rates?|best rates?)\b/i];

describe("city market pages", () => {
  it("covers four Central Valley cities and one Texas metro", () => {
    assert.deepEqual(CITY_MARKETS.map((c) => c.slug), ["visalia-ca", "fresno-ca", "clovis-ca", "bakersfield-ca", "houston-tx"]);
    assert.equal(cityMarketsForState("TX").length, 1);
  });

  it("adds up the extra HMDA metros: loan types and purposes each equal the originated count", () => {
    for (const [code, d] of Object.entries(CITY_EXTRA_HMDA)) {
      const n = d.y2024.actions.originated.count;
      const t = d.y2024.loanTypes;
      assert.equal(t.conventional.count + t.fha.count + t.va.count + t.usda.count, n, `${code} loan types`);
      const p = d.y2024.purposes;
      assert.equal(p.purchase.count + p.homeImprovement.count + p.refinance.count + p.cashOutRefinance.count + p.other.count + p.notApplicable.count, n, `${code} purposes`);
    }
  });

  it("gives every city its own title, H1 and description within the length limits", () => {
    const models = CITY_MARKETS.map(cityMarketModel);
    for (const m of models) {
      assert.ok(m.title.length <= 60, `${m.market.slug} title ${m.title.length}`);
      assert.ok(m.description.length >= 100 && m.description.length <= 155, `${m.market.slug} description ${m.description.length}`);
      assert.ok(m.title.includes(m.market.city) && m.h1.includes(m.market.city) && m.description.includes(m.market.city));
    }
    for (const key of ["title", "h1", "description"] as const) assert.equal(new Set(models.map((m) => m[key])).size, models.length, key);
  });

  it("has three buyer angles, a down payment example and at least three FAQs per city", () => {
    for (const c of CITY_MARKETS) {
      const m = cityMarketModel(c);
      assert.equal(m.angles.length, 3, c.slug);
      assert.ok(m.faq.length >= 3, c.slug);
      assert.ok(m.housing && m.down, `${c.slug} home values`);
      assert.ok(m.tableZips.length >= 3 && m.tableZips.length <= 8, `${c.slug} table rows`);
      assert.ok(m.down.twenty > m.down.fha * 5);
    }
  });

  it("picks angles from each city's own loan mix, not one fixed set", () => {
    const sets = new Set(CITY_MARKETS.map((c) => cityMarketModel(c).angles.map((a) => a.key).join(",")));
    assert.ok(sets.size >= 3, [...sets].join(" | "));
  });

  it("never quotes a rate or promises approval", () => {
    for (const c of CITY_MARKETS) {
      const m = cityMarketModel(c);
      for (const text of [m.title, m.description, cityMarketText(m), ...m.faq.map((f) => f.a)]) {
        for (const pattern of FORBIDDEN) assert.doesNotMatch(text, pattern, `${c.slug}: ${pattern}`);
      }
    }
  });

  it("keeps the four distinct cities indexable and Clovis out of search", () => {
    for (const c of CITY_MARKETS) {
      const score = cityMaxSimilarity(c).score;
      if (c.pilotNoindex) assert.equal(isCityMarketIndexable(c), false, c.slug);
      else assert.ok(score < CITY_UNIQUENESS_THRESHOLD && isCityMarketIndexable(c), `${c.slug} similarity ${score}`);
    }
  });

  it("is in the sitemap only when indexable, with the hub", () => {
    const paths = new Set(sitemap().map((e) => new URL(e.url).pathname));
    assert.ok(paths.has(CITY_MARKET_HUB_PATH));
    for (const c of CITY_MARKETS) assert.equal(paths.has(cityMarketPath(c)), isCityMarketIndexable(c), c.slug);
  });

  it("sends borrowers to the borrower intake and keeps loan-officer pricing off the page", () => {
    assert.equal(CITY_MARKET_INTAKE_HREF, `/embed/intake?funnelSource=${CITY_MARKET_FUNNEL_SOURCE}`);
    assert.equal(parseFunnelSourceParam(CITY_MARKET_FUNNEL_SOURCE), CITY_MARKET_FUNNEL_SOURCE);
    const src = readFileSync("src/components/city-market/city-market-page.tsx", "utf8");
    assert.doesNotMatch(src, /\/pricing|\/cerebro|\/features|app\.ypnus\.com/);
    assert.match(src, /Marketing technology only/);
    assert.doesNotMatch(src, /reviewedBy|Reviewed by/i);
  });
});
