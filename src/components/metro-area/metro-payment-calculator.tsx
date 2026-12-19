"use client";

import { useId, useState } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { formatUsd } from "@/lib/format";
import { DEFAULT_INSURANCE_RATE_PCT, DEFAULT_TAX_RATE_PCT, paymentBreakdown } from "@/lib/home-calc";

const FIELD = "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";
const num = (raw: string, max: number) => Math.min(max, Math.max(0, Number(raw.replace(/[^0-9.]/g, "")) || 0));

/** Payment estimate that opens on a local home value. The rate is an example the visitor can change, never a quote. */
export function MetroPaymentCalculator({ place, homePrice, exampleRatePct }: { place: string; homePrice: number; exampleRatePct: number }) {
  const id = useId();
  const [price, setPrice] = useState(homePrice.toLocaleString("en-US"));
  const [down, setDown] = useState("20");
  const [rate, setRate] = useState(String(exampleRatePct));
  const [term, setTerm] = useState(30);
  const p = num(price, 20_000_000);
  const result = paymentBreakdown({ homePrice: p, downPayment: (p * num(down, 100)) / 100, annualRatePct: num(rate, 25), termYears: term });
  const fields = [
    { key: "price", label: "Home price ($)", value: price, set: setPrice },
    { key: "down", label: "Down payment (%)", value: down, set: setDown },
    { key: "rate", label: "Example interest rate (%)", value: rate, set: setRate },
  ];
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key}>
            <label htmlFor={`${id}-${f.key}`} className="block text-sm font-semibold text-slate-800">
              {f.label}
            </label>
            <input id={`${id}-${f.key}`} inputMode="decimal" autoComplete="off" value={f.value} onChange={(e) => f.set(e.target.value)} className={FIELD} />
          </div>
        ))}
        <div>
          <label htmlFor={`${id}-term`} className="block text-sm font-semibold text-slate-800">
            Loan term
          </label>
          <select id={`${id}-term`} value={term} onChange={(e) => setTerm(Number(e.target.value))} className={FIELD}>
            <option value={30}>30 years</option>
            <option value={15}>15 years</option>
          </select>
        </div>
      </div>
      <p className="mt-5 text-sm text-slate-700" aria-live="polite">
        Estimated monthly payment in {place}
        <span className="block text-3xl font-bold text-[#13254a]">{formatUsd(Math.round(result.total))}</span>
        {formatUsd(Math.round(result.principalAndInterest))} of that is principal and interest.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        Adds example property tax ({DEFAULT_TAX_RATE_PCT}% of the price a year), home insurance ({DEFAULT_INSURANCE_RATE_PCT}%) and, under 20% down, mortgage insurance.
        The rate is an example, not a quote.
      </p>
      <CalculatorDisclaimer />
    </div>
  );
}
