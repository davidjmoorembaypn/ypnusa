import assert from "node:assert/strict";
import { test } from "node:test";
import { PIPELINE_DEFAULTS, buildPipelinePlan, costPerFundedLoan, parseAmount } from "./lo-pipeline";

test("estimates cost per funded loan from lead cost and a percent close rate", () => {
  assert.equal(costPerFundedLoan(40, 5), 800);
  assert.equal(costPerFundedLoan(0, 20), 0);
  assert.equal(costPerFundedLoan(40, 0), null);
  assert.equal(costPerFundedLoan(40, 101), null);
  assert.equal(costPerFundedLoan(Number.NaN, 5), null);
});

test("works the default example through", () => {
  const plan = buildPipelinePlan(PIPELINE_DEFAULTS);
  assert.ok(plan);
  assert.equal(plan.compPerLoan, 3_500);
  assert.equal(plan.loansPerYear, 43); // 150,000 / 3,500 = 42.9, rounded up
  assert.equal(plan.loansPerMonth, 3.6);
  assert.equal(plan.leadsPerMonth, 120); // 3.58 loans / 3%
  assert.equal(plan.leadsPerWeek, 28);
  assert.equal(plan.yearlyLeadSpend, 57_600);
  assert.equal(plan.leadSpendPctOfGoal, 38);
});

test("free leads cost nothing", () => {
  const plan = buildPipelinePlan({ ...PIPELINE_DEFAULTS, costPerLead: 0 });
  assert.equal(plan?.yearlyLeadSpend, 0);
});

test("unusable inputs give null, never Infinity", () => {
  assert.equal(buildPipelinePlan({ ...PIPELINE_DEFAULTS, bps: 0 }), null);
  assert.equal(buildPipelinePlan({ ...PIPELINE_DEFAULTS, closeRatePct: 0 }), null);
  assert.equal(buildPipelinePlan({ ...PIPELINE_DEFAULTS, closeRatePct: 120 }), null);
  assert.equal(buildPipelinePlan({ ...PIPELINE_DEFAULTS, loanAmount: Number.NaN }), null);
});

test("parses typed amounts", () => {
  assert.equal(parseAmount("$350,000"), 350_000);
  assert.equal(parseAmount("3%"), 3);
  assert.ok(Number.isNaN(parseAmount("")));
  assert.ok(Number.isNaN(parseAmount("abc")));
});
