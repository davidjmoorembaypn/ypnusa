import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { monthlyPrincipalAndInterest } from "./home-calc";
import { DEFAULT_COMPARE, compareAll, compareFromParams, compareOption, compareToParams, optionTitle, type CompareOption } from "./loan-compare";

const near = (actual: number, expected: number, tolerance = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

const shared = DEFAULT_COMPARE.shared;
const [fha, conv5, conv20] = DEFAULT_COMPARE.options;

describe("three-option comparison math", () => {
  it("FHA: the upfront premium is 1.75% of the base loan and is added to the loan when financed", () => {
    const r = compareOption(shared, fha);
    near(r.downPayment, 15_750);
    near(r.baseLoan, 434_250);
    near(r.upfrontMip, 7_599.38);
    near(r.financedLoan, 441_849.38);
    near(r.principalAndInterest, monthlyPrincipalAndInterest(441_849.375, 6.5, 30));
    // Annual premium is on the base loan: 434,250 x 0.55% / 12.
    near(r.mortgageInsurance, 199.03);
    // Financed, so it is not paid at closing: down payment plus 2.5% of the price.
    near(r.cashToClose, 15_750 + 11_250);
  });

  it("FHA: an upfront premium paid at closing leaves the loan alone and raises cash to close", () => {
    const r = compareOption(shared, { ...fha, financeUpfront: false });
    near(r.financedLoan, 434_250);
    near(r.cashToClose, 15_750 + 11_250 + 7_599.38);
    assert.ok(r.principalAndInterest < compareOption(shared, fha).principalAndInterest);
  });

  it("FHA keeps mortgage insurance at 20% down; conventional drops it", () => {
    assert.ok(compareOption(shared, { ...fha, downPct: 20 }).mortgageInsurance > 0);
    assert.equal(compareOption(shared, conv20).mortgageInsurance, 0);
    assert.equal(compareOption(shared, { ...conv5, downPct: 20 }).mortgageInsurance, 0);
    near(compareOption(shared, conv5).mortgageInsurance, (427_500 * 0.55) / 100 / 12);
    assert.equal(compareOption(shared, conv5).upfrontMip, 0);
  });

  it("the total is the sum of its parts, HOA included", () => {
    const r = compareOption({ ...shared, hoaMonthly: 250 }, conv5);
    assert.equal(r.hoa, 250);
    near(r.propertyTax, 412.5);
    near(r.insurance, 131.25);
    near(r.total, r.principalAndInterest + r.propertyTax + r.insurance + r.hoa + r.mortgageInsurance, 1e-9);
  });

  it("more down means a lower payment and more cash, across the default three", () => {
    const [a, b, c] = compareAll(DEFAULT_COMPARE);
    assert.ok(a.total > b.total && b.total > c.total);
    assert.ok(a.cashToClose < b.cashToClose && b.cashToClose < c.cashToClose);
  });

  it("never returns NaN for empty or absurd input", () => {
    const bad: CompareOption = { program: "fha", downPct: Number.NaN, ratePct: Number.NaN, miRatePct: -5, financeUpfront: true };
    const r = compareOption({ ...shared, homePrice: Number.NaN, hoaMonthly: -1, termYears: 0 }, bad);
    for (const value of Object.values(r)) assert.ok(Number.isFinite(value) && value >= 0);
    assert.equal(compareOption(shared, { ...conv5, downPct: 150 }).baseLoan, 0);
  });

  it("names a column by program and down payment", () => {
    assert.equal(optionTitle(fha), "FHA, 3.5% down");
    assert.equal(optionTitle(conv20), "Conventional, 20% down");
  });
});

describe("comparison links", () => {
  it("round-trips through link parameters", () => {
    const state = {
      shared: { homePrice: 615_000, taxRatePct: 1.25, insuranceRatePct: 0.4, hoaMonthly: 180, termYears: 15, closingCostPct: 3 },
      options: [
        { program: "fha", downPct: 3.5, ratePct: 6.125, miRatePct: 0.5, financeUpfront: false },
        { program: "conv", downPct: 10, ratePct: 6.375, miRatePct: 0.4, financeUpfront: false },
        { program: "conv", downPct: 25, ratePct: 6.25, miRatePct: 0.55, financeUpfront: false },
      ],
    } satisfies typeof DEFAULT_COMPARE;
    const params = compareToParams(state);
    assert.equal(params.get("a"), "fha:3.5:6.125:0.5:0");
    assert.deepEqual(compareFromParams(Object.fromEntries(params)), state);
    assert.deepEqual(compareFromParams(Object.fromEntries(compareToParams(DEFAULT_COMPARE))), DEFAULT_COMPARE);
  });

  it("is ignored unless the link asks for compare mode", () => {
    assert.equal(compareFromParams({}), null);
    assert.equal(compareFromParams({ mode: "payment", price: "500000" }), null);
  });

  it("falls back to defaults for anything that is not a plain number in range", () => {
    const state = compareFromParams({
      mode: "compare",
      price: "<script>alert(1)</script>",
      tax: "-3",
      ins: "1e9",
      hoa: "999999999",
      term: "20",
      cc: "99",
      a: "va:0:6.5:0",
      b: "conv:500:99:77",
      c: ["conv:15:6:0.3", "ignored"],
    })!;
    assert.deepEqual(state.shared, DEFAULT_COMPARE.shared);
    assert.deepEqual(state.options[0], DEFAULT_COMPARE.options[0]);
    assert.deepEqual(state.options[1], { program: "conv", downPct: 5, ratePct: 6.5, miRatePct: 0.55, financeUpfront: false });
    assert.deepEqual(state.options[2], { program: "conv", downPct: 15, ratePct: 6, miRatePct: 0.3, financeUpfront: false });
  });
});
