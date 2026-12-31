"use client";

import { useState } from "react";
import { formatUsd } from "@/lib/format";
import { bankStatementIncome, DEFAULT_EXPENSE_PCT, type IncomeSource } from "@/lib/niche-calc";
import { ChoiceField, NumberField, ResultRow } from "./fields";

const SOURCES: ReadonlyArray<{ value: IncomeSource; label: string }> = [
  { value: "business", label: "Business bank statements" },
  { value: "personal", label: "Personal bank statements" },
  { value: "1099", label: "1099 income" },
];

const TOTAL_LABEL: Record<IncomeSource, string> = {
  business: "Business deposits over the whole period",
  personal: "Deposits from your business over the whole period",
  "1099": "1099 income over the whole period",
};

const EXPENSE_HINT: Record<IncomeSource, string> = {
  business: "50% is one lender's published starting point. Others use 15% to 85%, or a letter from your CPA.",
  personal: "Often 0%, because business costs were usually paid before the money reached you.",
  "1099": "10% is one lender's published figure. Others set aside more.",
};

export function BankStatementCalculator() {
  const [source, setSource] = useState<IncomeSource>("business");
  const [totalDeposits, setTotalDeposits] = useState(240_000);
  const [months, setMonths] = useState<"12" | "24">("12");
  const [expensePct, setExpensePct] = useState(DEFAULT_EXPENSE_PCT.business);
  const [ownershipPct, setOwnershipPct] = useState(100);
  const result = bankStatementIncome({ source, totalDeposits, months: months === "24" ? 24 : 12, expensePct, ownershipPct });

  return (
    <div className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8 lg:grid-cols-2">
      <div className="space-y-5">
        <ChoiceField
          label="How do you show your income?"
          value={source}
          options={SOURCES}
          onChange={(next) => {
            setSource(next);
            setExpensePct(DEFAULT_EXPENSE_PCT[next]);
          }}
        />
        <ChoiceField label="How many months?" value={months} options={[{ value: "12", label: "12 months" }, { value: "24", label: "24 months" }]} onChange={setMonths} />
        <NumberField
          label={TOTAL_LABEL[source]}
          prefix="$"
          value={totalDeposits}
          onChange={setTotalDeposits}
          hint="Leave out transfers between your own accounts, loans, refunds and gifts."
        />
        <NumberField label="Set aside for business costs" suffix="%" max={100} value={expensePct} onChange={setExpensePct} hint={EXPENSE_HINT[source]} />
        {source === "business" ? <NumberField label="Your share of the business" suffix="%" max={100} value={ownershipPct} onChange={setOwnershipPct} /> : null}
      </div>
      <div className="rounded-2xl bg-violet-50 p-5 sm:p-6" aria-live="polite">
        <p className="text-sm font-semibold text-violet-900">Estimated monthly income a lender might count</p>
        <p className="mt-1 text-4xl font-bold tabular-nums text-slate-900" data-testid="monthly-income">
          {formatUsd(result.monthlyIncome)}
        </p>
        <dl className="mt-5 divide-y divide-violet-200 border-t border-violet-200">
          <ResultRow label="Average coming in each month" value={formatUsd(result.monthlyDeposits)} />
          <ResultRow label="Set aside for business costs" value={`-${formatUsd(result.monthlyExpenses)}`} />
          {source === "business" && ownershipPct < 100 ? <ResultRow label="Your share" value={`${ownershipPct}%`} /> : null}
          <ResultRow label="Over a year" value={formatUsd(result.yearlyIncome)} strong />
        </dl>
        <p className="mt-4 text-xs leading-5 text-slate-700">
          An estimate from the numbers you typed. It is not a decision about a loan. The lender reads the statements and decides which deposits count.
        </p>
      </div>
    </div>
  );
}
