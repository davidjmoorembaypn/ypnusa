"use client";

import { useId, useState } from "react";
import { formatUsd } from "@/lib/format";
import { heirBuyout } from "@/lib/heir-buyout";

const FIELDS = [
  { key: "value", label: "Estimated home value ($)" },
  { key: "mortgage", label: "Mortgage balance still owed ($)" },
  { key: "heirs", label: "Number of heirs with equal shares" },
  { key: "sellingCostPercent", label: "Your estimate of selling costs (% of price)" },
] as const;

type Key = (typeof FIELDS)[number]["key"];

/** "$1,200,000" and "1200000" both work. Empty is not zero. */
function toNumber(text: string): number {
  const clean = text.replace(/[$,%\s]/g, "");
  return clean ? Number(clean) : Number.NaN;
}

export function HeirBuyoutEstimator() {
  const id = useId();
  const [form, setForm] = useState<Record<Key, string>>({ value: "600,000", mortgage: "150,000", heirs: "3", sellingCostPercent: "6" });
  const result = heirBuyout({
    value: toNumber(form.value),
    mortgage: toNumber(form.mortgage),
    heirs: toNumber(form.heirs),
    sellingCostPercent: toNumber(form.sellingCostPercent),
  });
  const rows: [string, string][] = result
    ? [
        ["Equity to share", formatUsd(Math.round(result.equity))],
        ["Each heir's equal share", formatUsd(Math.round(result.share))],
        ["If one heir keeps it: paid to the others", formatUsd(Math.round(result.owedToOthers))],
        ["Estimated buyout refinance (old loan plus buyout)", `${formatUsd(Math.round(result.newLoan))} (${result.loanToValue}% of value)`],
        ["If you sell instead: each heir's share", formatUsd(Math.round(result.saleShare))],
      ]
    : [];

  return (
    <div className="mt-5 grid gap-6 rounded-2xl border border-slate-300 bg-white p-5 md:grid-cols-2">
      <div className="grid content-start gap-4">
        {FIELDS.map((field) => (
          <label key={field.key} htmlFor={`${id}-${field.key}`} className="block text-sm font-semibold">
            {field.label}
            <input
              id={`${id}-${field.key}`}
              inputMode="decimal"
              autoComplete="off"
              maxLength={14}
              value={form[field.key]}
              onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-400 px-3 py-2 text-base"
            />
          </label>
        ))}
      </div>
      <div aria-live="polite">
        {result ? (
          <dl className="divide-y divide-slate-200">
            {rows.map(([label, value]) => (
              <div key={label} className="py-2.5">
                <dt className="text-sm text-slate-700">{label}</dt>
                <dd className="text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-lg bg-amber-50 p-3 text-sm">
            Enter a home value higher than the mortgage balance, and 2 to 20 heirs. If more is owed than the home is worth, there is no equity to divide, so talk to the loan servicer and an attorney first.
          </p>
        )}
      </div>
      <p className="text-xs leading-5 text-slate-700 md:col-span-2">
        Educational math only, not a rate quote or a loan offer. The starting numbers are made up. It assumes equal shares and leaves out loan costs, taxes, other liens and estate expenses.
      </p>
    </div>
  );
}
