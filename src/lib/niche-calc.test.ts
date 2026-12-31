import assert from "node:assert/strict";
import { test } from "node:test";
import { bankStatementIncome, dscrMeaning, formatDscr, shortTermRental, type ShortTermRentalInput } from "./niche-calc";

test("business deposits: half set aside, times the owner's share, by the month", () => {
  const r = bankStatementIncome({ source: "business", totalDeposits: 600_000, months: 24, expensePct: 50, ownershipPct: 60 });
  assert.equal(r.monthlyDeposits, 25_000);
  assert.equal(r.monthlyExpenses, 12_500);
  assert.equal(r.monthlyIncome, 7_500);
  assert.equal(r.yearlyIncome, 90_000);
});

test("matches a lender's published example: $25,000 a month at 50% is $12,500", () => {
  assert.equal(bankStatementIncome({ source: "business", totalDeposits: 300_000, months: 12, expensePct: 50, ownershipPct: 100 }).monthlyIncome, 12_500);
});

test("ownership share only applies to business statements", () => {
  assert.equal(bankStatementIncome({ source: "personal", totalDeposits: 120_000, months: 12, expensePct: 0, ownershipPct: 50 }).monthlyIncome, 10_000);
  assert.equal(bankStatementIncome({ source: "1099", totalDeposits: 120_000, months: 12, expensePct: 10, ownershipPct: 50 }).monthlyIncome, 9_000);
});

const RENTAL: ShortTermRentalInput = {
  price: 400_000, downPaymentPct: 25, ratePct: 0, termYears: 30, nightlyRate: 200, occupancyPct: 60, countedPct: 80,
  yearlyTaxes: 4_800, yearlyInsurance: 2_400, monthlyHoa: 50, monthlyOperating: 1_000,
};

test("short-term rental: counted income over the full payment", () => {
  const r = shortTermRental(RENTAL);
  assert.equal(r.loanAmount, 300_000);
  assert.equal(r.yearlyGross, 43_800);
  assert.equal(r.monthlyGross, 3_650);
  assert.equal(r.monthlyCounted, 2_920);
  // 300,000 / 360 + 400 + 200 + 50
  assert.ok(Math.abs(r.monthlyPayment - 1_483.33) < 0.01);
  assert.ok(Math.abs((r.dscr ?? 0) - 2_920 / 1_483.3333) < 1e-6);
  assert.ok(Math.abs(r.monthlyCashFlow - (3_650 - 1_483.3333 - 1_000)) < 0.01);
});

test("at the break-even occupancy the ratio is 1", () => {
  const { breakEvenOccupancyPct } = shortTermRental({ ...RENTAL, ratePct: 7 });
  assert.ok(breakEvenOccupancyPct);
  assert.ok(Math.abs((shortTermRental({ ...RENTAL, ratePct: 7, occupancyPct: breakEvenOccupancyPct }).dscr ?? 0) - 1) < 1e-9);
});

test("no payment, no ratio; no occupancy that would cover it, no break-even", () => {
  assert.equal(shortTermRental({ ...RENTAL, price: 0, yearlyTaxes: 0, yearlyInsurance: 0, monthlyHoa: 0 }).dscr, null);
  assert.equal(shortTermRental({ ...RENTAL, nightlyRate: 10 }).breakEvenOccupancyPct, null);
  assert.equal(shortTermRental({ ...RENTAL, nightlyRate: 0 }).breakEvenOccupancyPct, null);
});

test("empty or odd numbers never give NaN", () => {
  for (const value of Object.values(shortTermRental({ ...RENTAL, price: Number.NaN, nightlyRate: Number.NaN, ratePct: -3 }))) assert.ok(value === null || Number.isFinite(value));
});

test("a ratio just under 1 is never shown as 1.00", () => {
  assert.equal(formatDscr(0.999), "0.99");
  assert.equal(formatDscr(1), "1.00");
  assert.match(dscrMeaning(0.999), /short/);
  assert.match(dscrMeaning(1.25), /25% to spare/);
  for (const ratio of [0.5, 1, 1.4]) assert.doesNotMatch(dscrMeaning(ratio), /qualif|approv|eligib/i);
});
