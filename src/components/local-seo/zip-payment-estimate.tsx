"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import { formatUsd } from "@/lib/format";
import { DEFAULT_INSURANCE_RATE_PCT, DEFAULT_PMI_RATE_PCT, PMI_DOWN_PAYMENT_THRESHOLD_PCT, paymentBreakdown } from "@/lib/home-calc";
import { track } from "@/lib/track";
import type { ZipPaymentScenario } from "@/lib/zip-payment-scenario";

const FIELD = "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";
const LINK = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";
const DOWN_CHOICES = [3, 5, 10, 15, 20, 25] as const;
const week = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const PMMS = "https://www.freddiemac.com/pmms";

/**
 * A monthly payment estimate for a typical home in one ZIP code, at Freddie Mac's weekly national
 * average. The average can't be edited or renamed: it is a published figure, not a rate anyone offers.
 * All the terms of the example (price, down payment, loan, number of payments, the average and what
 * it leaves out) stay in one full-size paragraph next to the payment.
 *
 * The wording is compliance text: change it only with the owner's approval.
 */
export function ZipPaymentEstimate({ scenario }: { scenario: ZipPaymentScenario }) {
  const id = useId();
  const { zip, place, rates, taxRatePct, conformingLimit } = scenario;
  const [priceText, setPriceText] = useState(scenario.homePrice.toLocaleString("en-US"));
  const [downPct, setDownPct] = useState<number>(10);
  const [term, setTerm] = useState<15 | 30>(30);
  const [touched, setTouched] = useState(false);

  const price = Math.min(20_000_000, Number(priceText.replace(/[^0-9]/g, "")) || 0);
  const averageRate = term === 30 ? rates.rate30 : rates.rate15;
  const pay = paymentBreakdown(
    { homePrice: price, downPayment: (price * downPct) / 100, annualRatePct: averageRate, termYears: term },
    { taxRatePct, insuranceRatePct: DEFAULT_INSURANCE_RATE_PCT, pmiRatePct: DEFAULT_PMI_RATE_PCT },
  );
  const lines: Array<[string, number]> = [
    ["Principal and interest", pay.principalAndInterest],
    ["Property tax", pay.propertyTax],
    ["Home insurance", pay.insurance],
    ...(pay.pmi > 0 ? ([["Mortgage insurance", pay.pmi]] as Array<[string, number]>) : []),
  ];
  const total = lines.reduce((sum, [, amount]) => sum + Math.round(amount), 0);
  const overLimit = conformingLimit !== null && pay.loanAmount > conformingLimit.amount;

  const change = (apply: () => void) => {
    apply();
    if (!touched) {
      setTouched(true);
      track("zip_payment_estimate_used", { zip });
    }
  };

  return (
    <section aria-labelledby={`${id}-heading`} className="mx-auto max-w-6xl px-6 py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">Local payment estimate</p>
      <h2 id={`${id}-heading`} className="mt-2 text-3xl font-semibold text-slate-900">
        What a home in {place} could cost a month
      </h2>
      <p className="mt-3 max-w-3xl leading-7 text-slate-700">
        This starts at the median home value in {zip}, {formatUsd(scenario.homePrice)} (Census, 2019-2023). Change it to the price you have in mind.
      </p>

      <div className="mt-6 grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:grid-cols-[20rem_1fr]">
        <div className="grid content-start gap-4">
          <div>
            <label htmlFor={`${id}-price`} className="block text-sm font-semibold text-slate-800">
              Home price ($)
            </label>
            <input id={`${id}-price`} inputMode="numeric" autoComplete="off" value={priceText} onChange={(e) => change(() => setPriceText(e.target.value))} className={FIELD} />
          </div>
          <div>
            <label htmlFor={`${id}-down`} className="block text-sm font-semibold text-slate-800">
              Down payment
            </label>
            <select id={`${id}-down`} value={downPct} onChange={(e) => change(() => setDownPct(Number(e.target.value)))} className={FIELD}>
              {DOWN_CHOICES.map((pct) => (
                <option key={pct} value={pct}>
                  {pct}% ({formatUsd((price * pct) / 100)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-term`} className="block text-sm font-semibold text-slate-800">
              Loan length
            </label>
            <select id={`${id}-term`} value={term} onChange={(e) => change(() => setTerm(e.target.value === "15" ? 15 : 30))} className={FIELD}>
              <option value={30}>30 years, fixed rate</option>
              <option value={15}>15 years, fixed rate</option>
            </select>
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-700" aria-live="polite">
            Estimated monthly payment
            <span className="mt-1 block text-4xl font-bold tabular-nums text-[#13254a]">{formatUsd(total)}</span>
          </p>
          <dl className="mt-4 divide-y divide-slate-100 border-y border-slate-100">
            {lines.map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-4 py-2 text-sm">
                <dt className="text-slate-700">{label}</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{formatUsd(Math.round(amount))}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 leading-7 text-slate-800">
            Based on a {formatUsd(price)} home, {formatUsd(price - pay.loanAmount)} down ({downPct}%), a {formatUsd(pay.loanAmount)} loan and {term * 12} equal
            monthly payments of principal and interest at {averageRate.toFixed(2)}%, the national average interest rate for {term}-year fixed-rate loans in{" "}
            <a href={PMMS} target="_blank" rel="noopener noreferrer" className={LINK}>
              Freddie Mac&rsquo;s survey
            </a>{" "}
            of {week.format(new Date(rates.date))}. That average is not an APR. An APR adds lender fees and is usually higher.
          </p>
          {overLimit ? (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-950 ring-1 ring-amber-200">
              This loan is above the {conformingLimit.year} conforming limit of {formatUsd(conformingLimit.amount)} for this county. The average covers loans up to that limit, so
              it may not fit a loan this size.
            </p>
          ) : null}
          <p className="mt-3 text-sm leading-6 text-slate-700">
            An estimate from YPN USA using public figures. It is not a loan offer, a rate quote or a loan estimate, and no lender or loan officer is offering these terms. Your
            rate, APR and payment depend on your credit, the home, the loan and the lender.
          </p>
          <Link
            href={borrowerIntakeHref(zip)}
            className="mt-5 inline-flex min-h-[48px] items-center rounded-full bg-amber-400 px-6 py-3 font-semibold text-[#09081b] hover:brightness-105"
          >
            Get real numbers from a loan officer
          </Link>
          <p className="mt-4 text-xs leading-relaxed text-slate-600">
            {scenario.taxNote} Home insurance uses an example of {DEFAULT_INSURANCE_RATE_PCT}% a year.
            {downPct < PMI_DOWN_PAYMENT_THRESHOLD_PCT ? ` Mortgage insurance uses an example of ${DEFAULT_PMI_RATE_PCT}% of the loan a year, often required with less than 20% down.` : ""}{" "}
            HOA dues are not included. Taxes and insurance can go up.
          </p>
          <CalculatorDisclaimer />
        </div>
      </div>
    </section>
  );
}
