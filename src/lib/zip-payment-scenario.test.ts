import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { zipMarket } from "@/lib/zip-market";
import { zipPaymentScenario } from "@/lib/zip-payment-scenario";

const now = new Date("2026-12-31T20:00:00Z");
const rates = { date: "2026-12-24", rate30: 7.21, rate15: 6.59 };

describe("payment estimate on a ZIP code page", () => {
  it("uses the ZIP code's own Census value and a new buyer's California tax", () => {
    const s = zipPaymentScenario("93291", now, rates);
    assert.ok(s);
    assert.equal(s.homePrice, zipMarket("93291")?.medianHomeValue);
    assert.equal(s.place, "Visalia 93291");
    assert.equal(s.taxRatePct, 1.1);
    assert.deepEqual(s.conformingLimit, { year: 2026, amount: 832_750 });
    assert.equal(zipPaymentScenario("93291", new Date("2027-01-05T00:00:00Z"), rates)?.conformingLimit?.amount, 855_400);
  });

  it("uses what owners pay in other states", () => {
    const s = zipPaymentScenario("75024", now, rates);
    assert.ok(s && s.taxRatePct > 1.2);
    assert.match(s.taxNote, /what owners in 75024 typically paid/);
  });

  it("gives nothing without a current average, a real ZIP code or a usable home value", () => {
    assert.equal(zipPaymentScenario("93291", now, null), null);
    assert.equal(zipPaymentScenario("00000", now, rates), null);
    assert.equal(zipPaymentScenario("90210", now, rates), null);
  });

  it("keeps every term of the example, and what the average is not, beside the payment", () => {
    const text = readFileSync("src/components/local-seo/zip-payment-estimate.tsx", "utf8").replace(/\s+/g, " ");
    for (const part of ["national average interest rate", "That average is not an APR", "monthly payments of principal and interest", "no lender or loan officer is offering these terms", "<CalculatorDisclaimer lang={lang} />", "el promedio nacional de la tasa de interés", "Ese promedio no es una tasa de porcentaje anual (APR)", "pagos mensuales iguales de capital e intereses", "ningún prestamista ni oficial de préstamos ofrece estas condiciones"]) {
      assert.ok(text.includes(part), part);
    }
    assert.doesNotMatch(text, /your rate is|you qualify|today&rsquo;s rate|locked/i);
  });

  it("stays off a ZIP code page held by a loan officer", () => {
    // The rule itself is tested in zip-page-settings.test.ts: off unless that officer turned it on.
    for (const page of ["src/app/zip/[zipcode]/page.tsx", "src/app/es/zip/[zipcode]/page.tsx"]) {
      const source = readFileSync(page, "utf8");
      assert.match(source, /publicZipPaymentScenario\(zipcode\)/);
      assert.doesNotMatch(source, /\bzipPaymentScenario\(/);
    }
  });
});
