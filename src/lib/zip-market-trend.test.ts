import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPORT_COUNTIES } from "@/content/market-report";
import { formatTrendChange, zipMarketTrend } from "./zip-market-trend";

describe("zipMarketTrend", () => {
  it("rejects anything that is not a 5-digit ZIP code", () => {
    assert.equal(zipMarketTrend("abc"), null);
    assert.equal(zipMarketTrend("9327"), null);
  });

  it("uses the county's own HMDA figures for a Central Valley ZIP code", () => {
    const trend = zipMarketTrend("93277");
    const tulare = REPORT_COUNTIES.find((c) => c.fips === "06107");
    assert.ok(trend && tulare);
    assert.equal(trend.scope, "county");
    assert.equal(trend.areaName, "Tulare County, CA");
    assert.equal(trend.reportPath, "/research/tulare-county-ca");
    // Newest period first; Tulare has 2025 figures.
    assert.deepEqual(trend.periods.map((p) => [p.fromYear, p.toYear]), [[2024, 2025], [2023, 2024]]);
    const purchase = trend.periods[1].rows.find((r) => r.label === "Purchase loans");
    assert.equal(purchase?.before, tulare.years[2023].purposes.purchase.count);
    assert.equal(purchase?.after, tulare.years[2024].purposes.purchase.count);
  });

  it("uses the metro area for a ZIP code in one of the 100 largest metros, and says so", () => {
    const trend = zipMarketTrend("83702");
    assert.ok(trend);
    assert.equal(trend.scope, "metro");
    assert.match(trend.areaName ?? "", /Boise.*metro area/);
    assert.equal(trend.reportPath, "/markets/metro/boise-id");
    assert.ok(trend.periods.length >= 1);
  });

  it("gives no borrowed numbers to a ZIP code outside the covered areas", () => {
    const trend = zipMarketTrend("59001"); // Absarokee, MT
    assert.ok(trend);
    assert.equal(trend.scope, "none");
    assert.deepEqual(trend.periods, []);
    assert.deepEqual(trend.takeaways, []);
  });

  it("writes takeaways in the past tense only, never as a forecast", () => {
    for (const zip of ["93277", "93720", "83702", "77002"]) {
      const trend = zipMarketTrend(zip);
      assert.ok(trend);
      assert.ok(trend.takeaways.length <= 3);
      for (const t of trend.takeaways) {
        assert.match(t, / (rose|fell|were level|was level) /);
        assert.doesNotMatch(t, /\b(will|expect|forecast|predict|projected|should)\b/i);
      }
    }
  });

  it("shows a rate change in percentage points, not percent", () => {
    assert.equal(formatTrendChange({ label: "x", before: 10, after: 10.4, change: 0.4, unit: "percent" }), "+0.4 pts");
    assert.equal(formatTrendChange({ label: "x", before: 100, after: 90, change: -10, unit: "loans" }), "-10%");
  });
});
