import assert from "node:assert/strict";
import { test } from "node:test";
import { HOME_VALUE_TOP_CODE, marketFromRow, parseMarketRows, taxFromRow, zipMarket, zipPropertyTax } from "./zip-market";

test("parses rows and keeps empty columns as null, not zero", () => {
  const rows = parseMarketRows("93618|315400|61250|5100|8200\n00601||17060||5397\nbad|1|2|3|4");
  assert.equal(rows.size, 2);
  assert.deepEqual(rows.get("00601"), { medianHomeValue: null, medianHouseholdIncome: 17060, ownerHouseholds: null, households: 5397, medianRealEstateTax: null });
});

test("builds a snapshot with price-to-income and owner share", () => {
  const m = marketFromRow({ medianHomeValue: 315_400, medianHouseholdIncome: 61_250, ownerHouseholds: 5_100, households: 8_200, medianRealEstateTax: null });
  assert.ok(m);
  assert.equal(m.medianHomeValue, 315_400);
  assert.equal(m.ownerSharePct, 62);
  assert.equal(m.priceToIncome, 5.1);
  assert.equal(m.homeValueTopCoded, false);
});

test("top-coded values are flagged and get no ratio", () => {
  const m = marketFromRow({ medianHomeValue: 2_000_001, medianHouseholdIncome: 250_001, ownerHouseholds: 10, households: 20, medianRealEstateTax: null });
  assert.ok(m);
  assert.equal(m.medianHomeValue, HOME_VALUE_TOP_CODE);
  assert.equal(m.homeValueTopCoded, true);
  assert.equal(m.incomeTopCoded, true);
  assert.equal(m.priceToIncome, null);
});

test("nothing to show gives null", () => {
  assert.equal(marketFromRow(undefined), null);
  assert.equal(marketFromRow({ medianHomeValue: null, medianHouseholdIncome: null, ownerHouseholds: 3, households: 5, medianRealEstateTax: null }), null);
});

test("malformed ZIP codes give null; a real one gets Census figures", () => {
  assert.equal(zipMarket("9361"), null);
  assert.equal(zipMarket("abcde"), null);
  const dinuba = zipMarket("93618");
  assert.ok(dinuba && dinuba.medianHomeValue && dinuba.medianHomeValue > 50_000);
  assert.equal(zipMarket("90210")?.homeValueTopCoded, true);
});

test("property tax is a percent of the median value, and a missing figure gives null", () => {
  const row = parseMarketRows("93618|300000|61250|5100|8200|2700").get("93618");
  assert.deepEqual(taxFromRow(row), { pct: 0.9, atLeast: false });
  assert.deepEqual(taxFromRow({ ...row!, medianHomeValue: 500_000, medianRealEstateTax: 10_001 }), { pct: 2, atLeast: true });
  assert.equal(taxFromRow(parseMarketRows("93618|300000|61250|5100|8200").get("93618")), null);
  assert.equal(taxFromRow({ ...row!, medianHomeValue: 2_000_001 }), null);
  assert.equal(taxFromRow(undefined), null);
  assert.equal(zipPropertyTax("9361"), null);
  assert.ok(zipPropertyTax("75024")!.pct > 1);
});
