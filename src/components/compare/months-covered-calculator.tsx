"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { formatUsd } from "@/lib/format";
import { monthsCovered } from "@/lib/months-covered";

const FIELD = "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";
const num = (raw: string) => Math.min(1_000_000, Math.max(0, Number(raw.replace(/[^0-9.]/g, "")) || 0));

/**
 * What one commission would pay for, with the visitor's own numbers. The starting values are
 * examples. It never says a loan will close or how many leads anyone gets.
 */
export function MonthsCoveredCalculator({ plans }: { plans: { name: string; price: number }[] }) {
  const id = useId();
  const [commission, setCommission] = useState("3,500");
  const [spend, setSpend] = useState("400");
  const rows = [
    ...plans.map((p) => ({ label: `YPN USA ${p.name} (${formatUsd(p.price)} a month)`, price: p.price })),
    { label: "What you spend now", price: num(spend) },
  ];
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-c`} className="block text-sm font-semibold text-slate-800">
            Your commission on one loan ($)
          </label>
          <input id={`${id}-c`} inputMode="decimal" autoComplete="off" value={commission} onChange={(e) => setCommission(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor={`${id}-s`} className="block text-sm font-semibold text-slate-800">
            Your monthly lead or tool spend ($)
          </label>
          <input id={`${id}-s`} inputMode="decimal" autoComplete="off" value={spend} onChange={(e) => setSpend(e.target.value)} className={FIELD} />
        </div>
      </div>
      <div aria-live="polite">
        <table className="mt-5 w-full text-left text-sm">
          <caption className="pb-2 text-left text-sm text-slate-700">If you close one loan, that commission would pay for:</caption>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-slate-200">
                <th scope="row" className="py-3 pr-3 font-medium text-slate-800">
                  {r.label}
                </th>
                <td className="py-3 text-right font-bold text-[#13254a]">{monthsCovered(num(commission), r.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-slate-600">
        The starting numbers are examples; use your own. This is arithmetic, not a forecast: no plan or lead source can promise a closed loan. See{" "}
        <Link href="/pricing" className="underline">
          plans and pricing
        </Link>
        .
      </p>
      <CalculatorDisclaimer />
    </div>
  );
}
