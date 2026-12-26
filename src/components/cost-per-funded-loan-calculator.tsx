"use client";

import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import Link from "next/link";
import { useId, useState } from "react";
import { costPerFundedLoan, parseAmount } from "@/lib/lo-pipeline";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const inputClass = "mt-2 block min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700";

export function CostPerFundedLoanCalculator() {
  const headingId = useId();
  const [cost, setCost] = useState("");
  const [rate, setRate] = useState("");
  const estimate = costPerFundedLoan(parseAmount(cost), parseAmount(rate));

  return (
    <section aria-labelledby={headingId} className="my-8 rounded-2xl border border-violet-200 bg-violet-50 p-5 text-slate-900 sm:p-6">
      <h2 id={headingId} className="text-xl font-semibold">Cost per funded loan calculator</h2>
      <p className="mt-2 text-sm text-slate-700">Enter two numbers for the lead source you want to compare.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Cost per lead ($)
          <input type="number" min="0" step="any" inputMode="decimal" placeholder="40" value={cost} onChange={(event) => setCost(event.target.value)} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Leads that turn into funded loans (%)
          <input type="number" min="0" max="100" step="any" inputMode="decimal" placeholder="3" value={rate} onChange={(event) => setRate(event.target.value)} className={inputClass} />
        </label>
      </div>
      <p role="status" className="mt-4 min-h-6 text-sm text-slate-800">
        {estimate === null ? "Enter a lead cost of $0 or more and a close rate above 0% and up to 100%." : (
          <>Estimated cost per funded loan <strong className="ml-2 text-lg">{currency.format(estimate)}</strong></>
        )}
      </p>
      <Link href="/check-zip" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-amber-400 px-4 text-sm font-semibold text-[#09081b] hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">
        Check demand in my ZIP code
      </Link>
      <CalculatorDisclaimer className="mt-4 text-slate-700" />
    </section>
  );
}
