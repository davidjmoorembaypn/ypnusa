"use client";

import { useId, useState } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { formatUsd } from "@/lib/format";
import { DEFAULT_INSURANCE_RATE_PCT, DEFAULT_PMI_RATE_PCT, PMI_DOWN_PAYMENT_THRESHOLD_PCT, paymentBreakdown } from "@/lib/home-calc";

const FIELD = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";
const digits = (text: string) => Number(text.replace(/[^0-9.]/g, "")) || 0;

/**
 * A monthly payment worked out from the visitor's own rate. The rate box starts empty on purpose: this
 * page is a loan officer's ad, and an ad that states a rate has to state an APR too (12 CFR 1026.24).
 */
export function PartnerPaymentCalculator({ homePrice, taxRatePct }: { homePrice: number; taxRatePct: number }) {
  const id = useId();
  const [price, setPrice] = useState(homePrice.toLocaleString("en-US"));
  const [down, setDown] = useState("10");
  const [rate, setRate] = useState("");
  const [term, setTerm] = useState(30);

  const homePriceUsd = Math.min(20_000_000, digits(price));
  const downPct = Math.min(95, digits(down));
  const ratePct = digits(rate);
  const ready = homePriceUsd > 0 && ratePct > 0 && ratePct <= 20;
  const pay = ready
    ? paymentBreakdown(
        { homePrice: homePriceUsd, downPayment: (homePriceUsd * downPct) / 100, annualRatePct: ratePct, termYears: term },
        { taxRatePct, insuranceRatePct: DEFAULT_INSURANCE_RATE_PCT, pmiRatePct: DEFAULT_PMI_RATE_PCT },
      )
    : null;
  const lines: Array<[string, number]> = pay
    ? [["Principal and interest", pay.principalAndInterest], ["Property tax", pay.propertyTax], ["Home insurance", pay.insurance], ...(pay.pmi > 0 ? ([["Mortgage insurance", pay.pmi]] as Array<[string, number]>) : [])]
    : [];

  return (
    <section aria-labelledby={`${id}-h`} className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <h2 id={`${id}-h`} className="text-xl font-semibold">Work out a monthly payment</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-800">
          Home price ($)
          <input value={price} onChange={(event) => setPrice(event.target.value)} inputMode="numeric" maxLength={14} className={FIELD} />
        </label>
        <label className="text-sm font-medium text-slate-800">
          Down payment (%)
          <input value={down} onChange={(event) => setDown(event.target.value)} inputMode="decimal" maxLength={5} className={FIELD} />
        </label>
        <label className="text-sm font-medium text-slate-800">
          Interest rate (%)
          <input value={rate} onChange={(event) => setRate(event.target.value)} inputMode="decimal" maxLength={6} placeholder="Type a rate" className={FIELD} />
        </label>
        <label className="text-sm font-medium text-slate-800">
          Loan length
          <select value={term} onChange={(event) => setTerm(Number(event.target.value))} className={FIELD}>
            {[30, 20, 15].map((years) => <option key={years} value={years}>{years} years, fixed rate</option>)}
          </select>
        </label>
      </div>
      <div aria-live="polite" className="mt-5">
        {pay ? (
          <>
            <p className="text-3xl font-semibold tabular-nums">{formatUsd(lines.reduce((sum, [, amount]) => sum + Math.round(amount), 0))} <span className="text-base font-normal text-slate-600">a month</span></p>
            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              {lines.map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="text-slate-700">{label}</dt>
                  <dd className="tabular-nums">{formatUsd(Math.round(amount))}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="rounded-xl bg-slate-50 p-4 text-slate-700">Type an interest rate to see the payment. We don&rsquo;t fill one in, because yours depends on your credit, the home and the loan.</p>
        )}
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        An estimate from your numbers, with property tax at {taxRatePct}% and insurance at {DEFAULT_INSURANCE_RATE_PCT}% of the price a year{downPct < PMI_DOWN_PAYMENT_THRESHOLD_PCT ? `, and mortgage insurance at ${DEFAULT_PMI_RATE_PCT}% of the loan` : ""}. HOA dues are not included.
      </p>
      <CalculatorDisclaimer />
    </section>
  );
}
