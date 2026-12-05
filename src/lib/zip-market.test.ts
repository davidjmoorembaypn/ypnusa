import assert from "node:assert/strict";
import { test } from "node:test";
import { HOME_VALUE_TOP_CODE, marketFromRow, parseMarketRows, zipMarket } from "./zip-market";

test("parses rows and keeps empty columns as null, not zero", () => {
  const rows = parseMarketRows("93618|315400|61250|5100|8200\n00601||17060||5397\nbad|1|2|3|4");
  assert.equal(rows.size, 2);
  assert.deepEqual(rows.get("00601"), { medianHomeValue: null, medianHouseholdIncome: 17060, ownerHouseholds: null, households: 5397 });
});

test("builds a snapshot with price-to-income and owner share", () => {
  const m = marketFromRow({ medianHomeValue: 315_400, medianHouseholdIncome: 61_250, ownerHouseholds: 5_100, households: 8_200 });
  assert.ok(m);
  assert.equal(m.medianHomeValue, 315_400);
  assert.equal(m.ownerSharePct, 62);
  assert.equal(m.priceToIncome, 5.1);
  assert.equal(m.homeValueTopCoded, false);
});

test("top-coded values are flagged and get no ratio", () => {
  const m = marketFromRow({ medianHomeValue: 2_000_001, medianHouseholdIncome: 250_001, ownerHouseholds: 10, households: 20 });
  assert.ok(m);
  assert.equal(m.medianHomeValue, HOME_VALUE_TOP_CODE);
  assert.equal(m.homeValueTopCoded, true);
  assert.equal(m.incomeTopCoded, true);
  assert.equal(m.priceToIncome, null);
});

test("nothing to show gives null", () => {
  assert.equal(marketFromRow(undefined), null);
  assert.equal(marketFromRow({ medianHomeValue: null, medianHouseholdIncome: null, ownerHouseholds: 3, households: 5 }), null);
});

test("malformed ZIP codes give null; a real one gets Census figures", () => {
  assert.equal(zipMarket("9361"), null);
  assert.equal(zipMarket("abcde"), null);
  const dinuba = zipMarket("93618");
  assert.ok(dinuba && dinuba.medianHomeValue && dinuba.medianHomeValue > 50_000);
  assert.equal(zipMarket("90210")?.homeValueTopCoded, true);
});
