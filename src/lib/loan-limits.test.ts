import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loanLimits } from "@/content/zip-flagship";
import {
  LOAN_LIMIT_STATES,
  allCounties,
  countiesForState,
  countiesForZip,
  getCounty,
  isLoanLimitStateIndexable,
  nationalLimits,
  stateSummary,
} from "@/lib/loan-limits";

describe("county loan limits", () => {
  it("has the national baseline and ceiling FHFA published", () => {
    assert.equal(nationalLimits(2026)[0].baseline, 832_750);
    assert.equal(nationalLimits(2027)[0].baseline, 855_400);
    assert.equal(nationalLimits(2026)[0].ceiling, 1_249_125);
    assert.equal(nationalLimits(2027)[0].ceiling, 1_283_100);
    assert.equal(nationalLimits(2027)[0].ceiling, Math.round(nationalLimits(2027)[0].baseline * 1.5));
    assert.equal(allCounties().length, 3235);
  });

  it("agrees with the Central Valley limits already on the ZIP pages", () => {
    for (const [fips, year] of [["06019", 2026], ["06019", 2027], ["06107", 2027], ["06031", 2026], ["06039", 2027]] as const) {
      const c = getCounty(fips);
      assert.ok(c, fips);
      const flagship = loanLimits(new Date(`${year}-06-01`));
      assert.equal((year === 2026 ? c.y2026 : c.y2027)[0], flagship.conformingOneUnit, `${fips} ${year}`);
    }
  });

  it("covers every state and keeps limits ascending by unit count", () => {
    for (const s of LOAN_LIMIT_STATES) assert.ok(countiesForState(s.code).length > 0, s.code);
    for (const c of allCounties()) {
      for (const y of [c.y2026, c.y2027]) assert.ok(y[0] < y[1] && y[1] < y[2] && y[2] < y[3], c.fips);
      assert.ok(c.y2027[0] >= c.y2026[0], c.fips);
    }
  });

  it("indexes only states with a county above the baseline", () => {
    assert.ok(isLoanLimitStateIndexable("CA"));
    assert.equal(stateSummary("AL").above2027, 0);
    assert.equal(isLoanLimitStateIndexable("AL"), false);
  });

  it("maps ZIP codes to counties", () => {
    assert.equal(countiesForZip("93711")?.[0].county?.name, "Fresno County");
    assert.equal(countiesForZip("00000"), null);
    const many = countiesForZip("97635");
    assert.ok(many && many.length >= 1);
    for (const r of countiesForZip("93711") ?? []) assert.ok(r.percent >= 1 && r.percent <= 100);
  });

  it("returns no county for Connecticut ZIP codes, which FHFA lists by planning region", () => {
    const ct = countiesForZip("06880");
    assert.ok(ct);
    assert.ok(ct.every((r) => r.county === null));
  });
});
