"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { formatUsd } from "@/lib/format";
import { missedLeadIllustration } from "@/lib/lead-benchmarks";
import { parseDollarInput, parseNumberInput } from "@/lib/roi";

const INPUT =
  "mt-2 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/30";

/** Applies the published averages to the visitor's own numbers. An illustration, not a forecast. */
export function MissedLeadCalculator() {
  const id = useId();
  const [inquiries, setInquiries] = useState("20");
  const [amount, setAmount] = useState("400,000");
  const [bps, setBps] = useState("125");
  const inquiriesValue = parseNumberInput(inquiries);
  const amountValue = parseDollarInput(amount);
  const bpsValue = parseNumberInput(bps);
  const result = missedLeadIllustration(inquiriesValue, amountValue, bpsValue);
  const fields = [
    { key: "inquiries", label: "Borrower inquiries per month", value: inquiries, set: setInquiries, bad: inquiriesValue === null },
    { key: "amount", label: "Average loan amount ($)", value: amount, set: setAmount, bad: !amountValue },
    { key: "bps", label: "Commission (basis points)", value: bps, set: setBps, bad: !bpsValue },
  ];

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl sm:p-8">
      <h3 className="text-xl font-semibold">Missed-Lead Revenue Leak Calculator</h3>
      <div className="mt-5 grid gap-5 sm:grid-cols-3">
        {fields.map((field) => (
          <div key={field.key}>
            <label htmlFor={`${id}-${field.key}`} className="block text-sm font-semibold">{field.label}</label>
            <input
              id={`${id}-${field.key}`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={field.value}
              onChange={(event) => field.set(event.target.value)}
              aria-invalid={field.bad || undefined}
              className={INPUT}
            />
          </div>
        ))}
      </div>

      <div aria-live="polite" className="mt-6">
        {result ? (
          <>
            <dl className="grid gap-4 sm:grid-cols-3">
              {[
                ["May arrive after hours", `~${result.afterHours} a month`, "at about 40%, a vendor estimate"],
                ["May never get a reply", `~${result.unanswered} a month`, "if 40% go unanswered, as in the Insellerate test"],
                ["Commission on one closed loan", formatUsd(result.commissionCents / 100, 0), "loan amount × basis points, before splits and costs"],
              ].map(([label, value, note]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <dt className="text-sm font-semibold text-slate-700">{label}</dt>
                  <dd className="mt-1 text-2xl font-bold text-[#13254a]">{value}</dd>
                  <dd className="mt-1 text-xs text-slate-600">{note}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 font-semibold">One extra closed loan at that commission would cover:</p>
            <ul className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
              {result.plans.map((plan) => (
                <li key={plan.tierId} className="rounded-xl bg-violet-50 px-4 py-3">
                  <strong>{plan.monthsCovered >= 1 ? `${plan.monthsCovered.toLocaleString("en-US")} ${plan.monthsCovered === 1 ? "month" : "months"}` : "Less than 1 month"}</strong>{" "}
                  of {plan.name} ({formatUsd(plan.monthlyCents / 100, 0)}/mo)
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-slate-700">Enter a number in each box to see the math.</p>
        )}
      </div>

      <p className="mt-5 text-sm text-slate-700">
        The after-hours and no-reply counts overlap, so don&rsquo;t add them. Most inquiries never become loans, and this doesn&rsquo;t predict how many of yours would.
      </p>
      <Link href="/check-zip" className="mt-5 inline-flex min-h-[48px] items-center rounded-full bg-violet-700 px-6 font-semibold text-white hover:bg-violet-800">
        Check my ZIP code
      </Link>
      <CalculatorDisclaimer className="mt-4 text-slate-600" />
    </div>
  );
}
