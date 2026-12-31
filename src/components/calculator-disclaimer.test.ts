import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CALCULATOR_DISCLAIMER } from "./calculator-disclaimer";

/** Every calculator, or the page that shows it when the calculator has no room for small print. */
const SHOWN_IN = [
  "src/components/homepage/client-calculator-preview.tsx",
  "src/components/homepage/InteractiveCalculator.tsx",
  "src/components/mortgage-calculator.tsx",
  "src/components/pricing-roi-calculator.tsx",
  "src/components/roi-loans-calculator.tsx",
  "src/components/cost-per-funded-loan-calculator.tsx",
  "src/app/tools/equity/page.tsx",
  "src/app/embed/equity/page.tsx",
  "src/components/niche-calculators/calculator-page.tsx",
  "src/app/tools/loan-officer-income-calculator/page.tsx",
];

test("the disclaimer keeps the owner's required wording", () => {
  assert.ok(CALCULATOR_DISCLAIMER.startsWith("Marketing technology only — not a commitment to lend."));
  assert.match(CALCULATOR_DISCLAIMER, /Cerebro.*never quotes or locks rates.*never makes credit decisions/);
});

test("every calculator shows the disclaimer", () => {
  for (const file of SHOWN_IN) assert.match(readFileSync(file, "utf8"), /<CalculatorDisclaimer[ /]/, file);
});
