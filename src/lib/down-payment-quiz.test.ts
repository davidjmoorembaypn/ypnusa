import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { californiaIncomeLimits, downPaymentHelpArea, REVIEW_BY } from "@/content/down-payment-help";
import { householdLimit, sortPrograms } from "@/lib/down-payment-quiz";
import { countiesForState } from "@/lib/loan-limits";

const now = new Date("2026-12-31T20:00:00Z");
const area = (zip: string, city: string, county: string) => {
  const found = downPaymentHelpArea({ zip, city, state: "CA", county }, now);
  assert.ok(found, zip);
  return found;
};
const ids = (rows: Array<{ program: { id: string } }>) => rows.map((r) => r.program.id);

describe("down payment help", () => {
  it("has both income limits for all 58 California counties", () => {
    const counties = countiesForState("CA");
    assert.equal(counties.length, 58);
    for (const { name } of counties) assert.ok(californiaIncomeLimits(name), name);
    assert.equal(californiaIncomeLimits("Dallas County"), null);
  });

  it("keeps every row to HUD's household size formula, so a typing slip shows", () => {
    const share = [0.7, 0.8, 0.9, 1, 1.08, 1.16, 1.24, 1.32];
    for (const { name } of countiesForState("CA")) {
      const row = californiaIncomeLimits(name)!.homeLowIncome;
      row.forEach((limit, i) => assert.ok(Math.abs(limit - row[3] * share[i]) <= 50, `${name}, ${i + 1} people`));
    }
  });

  it("uses the limit for the household's size", () => {
    const tulare = area("93291", "Visalia", "Tulare County");
    assert.equal(householdLimit(tulare, 4), 77_700);
    assert.equal(householdLimit(tulare, 1), 54_400);
    assert.equal(householdLimit(tulare, 12), 102_600);
    assert.equal(tulare.calhfaLimit, 192_000);
  });

  it("sorts programs by income, household size and whether the buyer owned a home", () => {
    const tulare = area("93291", "Visalia", "Tulare County");
    const low = sortPrograms(tulare, { householdSize: 4, yearlyIncomeUsd: 77_700, ownedHomeRecently: false });
    assert.deepEqual(ids(low.ask), ["self-help-enterprises", "calhfa-myhome", "gsfa-golden-opportunities"]);
    const middle = sortPrograms(tulare, { householdSize: 4, yearlyIncomeUsd: 90_000, ownedHomeRecently: false });
    assert.deepEqual(ids(middle.unlikely), ["self-help-enterprises"]);
    assert.equal(middle.unlikely[0].fit, "over_limit");
    const repeat = sortPrograms(tulare, { householdSize: 4, yearlyIncomeUsd: 60_000, ownedHomeRecently: true });
    assert.deepEqual(ids(repeat.ask), ["gsfa-golden-opportunities"]);
    assert.ok(repeat.unlikely.every((r) => r.fit === "first_time_only"));
  });

  it("shows a city's program only in that city", () => {
    const programs = (zip: string, city: string, county: string) => area(zip, city, county).programs.map((p) => p.id);
    assert.ok(programs("93720", "Fresno", "Fresno County").includes("fresno-city-map"));
    assert.ok(!programs("93654", "Reedley", "Fresno County").includes("fresno-city-map"));
    assert.ok(programs("93654", "Reedley", "Fresno County").includes("fresno-county-hap"));
    assert.ok(programs("93230", "Hanford", "Kings County").includes("hanford-home-sweet-home"));
    assert.deepEqual(programs("90001", "Los Angeles", "Los Angeles County"), ["calhfa-myhome", "gsfa-golden-opportunities"]);
  });

  it("hides outside California and once the yearly limits are due for a new check", () => {
    assert.equal(downPaymentHelpArea({ zip: "75201", city: "Dallas", state: "TX", county: "Dallas County" }, now), null);
    const later = new Date(`${REVIEW_BY}T00:00:00Z`);
    later.setUTCDate(later.getUTCDate() + 1);
    assert.equal(downPaymentHelpArea({ zip: "93291", city: "Visalia", state: "CA", county: "Tulare County" }, later), null);
  });

  it("never says a buyer qualifies, and sends no answers anywhere", () => {
    const page = readFileSync("src/components/local-seo/down-payment-quiz.tsx", "utf8");
    assert.doesNotMatch(page, /(?<!whether )you(?:'re|&rsquo;re| are)? (?:qualif|eligible|approved)/i);
    assert.match(page, /not an application, an approval or a decision about whether you qualify/);
    assert.doesNotMatch(page, /fetch\(|postJson|localStorage/);
    assert.match(page, /track\("down_payment_quiz_done", \{ zip: area\.zip \}\)/);
  });
});
