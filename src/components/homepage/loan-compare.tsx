"use client";

import { useId, useMemo, useState } from "react";
import { formatUsd } from "@/lib/format";
import { track } from "@/lib/track";
import {
  FHA_UPFRONT_MIP_PCT,
  PROGRAM_LABEL,
  compareAll,
  compareToParams,
  optionTitle,
  type CompareOption,
  type CompareProgram,
  type CompareResult,
  type CompareShared,
  type CompareState,
} from "@/lib/loan-compare";
import { DEFAULT_FHA_ANNUAL_MIP_PCT } from "@/lib/loan-compare";
import { DEFAULT_PMI_RATE_PCT, PMI_DOWN_PAYMENT_THRESHOLD_PCT } from "@/lib/home-calc";

const FIELD = "mt-1 min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900";
const LABEL = "block text-sm font-semibold text-slate-700";
const LETTERS = ["A", "B", "C"] as const;

const toNumber = (value: string) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function Num({ label, value, onChange, step = 1, max, prefix, suffix }: { label: string; value: number; onChange: (n: number) => void; step?: number; max?: number; prefix?: string; suffix?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        {prefix ? <span className="pointer-events-none absolute left-3 top-[1.4rem] text-slate-500">{prefix}</span> : null}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => onChange(max === undefined ? toNumber(e.target.value) : Math.min(toNumber(e.target.value), max))}
          className={`${FIELD} ${prefix ? "pl-7" : ""} ${suffix ? "pr-9" : ""}`}
        />
        {suffix ? <span className="pointer-events-none absolute right-3 top-[1.4rem] text-slate-500">{suffix}</span> : null}
      </div>
    </div>
  );
}

/** "+$142/mo" against option A; nothing for A itself or a difference under a dollar. */
function Delta({ amount, suffix, lowerIsBetter = true }: { amount: number; suffix: string; lowerIsBetter?: boolean }) {
  const rounded = Math.round(amount);
  if (rounded === 0) return <span className="text-xs text-slate-500">same as A</span>;
  const better = lowerIsBetter ? rounded < 0 : rounded > 0;
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${better ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
      {rounded > 0 ? "+" : "-"}
      {formatUsd(Math.abs(rounded))}
      {suffix} vs A
    </span>
  );
}

function OptionCard({
  index,
  option,
  result,
  base,
  termYears,
  onChange,
}: {
  index: number;
  option: CompareOption;
  result: CompareResult;
  base: CompareResult;
  termYears: number;
  onChange: (next: CompareOption) => void;
}) {
  const programId = useId();
  const financeId = useId();
  const fha = option.program === "fha";
  const chargesMi = fha || option.downPct < PMI_DOWN_PAYMENT_THRESHOLD_PCT;
  const rows: Array<[string, string]> = [
    [`Principal & interest (${termYears}-yr)`, formatUsd(result.principalAndInterest)],
    ["Est. property tax", formatUsd(result.propertyTax)],
    ["Est. homeowners insurance", formatUsd(result.insurance)],
    ["HOA dues", formatUsd(result.hoa)],
    [fha ? "Est. FHA mortgage insurance" : chargesMi ? "Est. PMI (under 20% down)" : "PMI (20% or more down)", formatUsd(result.mortgageInsurance)],
  ];
  return (
    <section aria-label={`Option ${LETTERS[index]}: ${optionTitle(option)}`} className="rounded-2xl border border-slate-300 bg-white p-4">
      <h3 className="text-base font-bold text-slate-900">
        <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-violet-700 text-xs text-white">{LETTERS[index]}</span>
        {optionTitle(option)}
      </h3>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor={programId} className={LABEL}>
            Loan type
          </label>
          <select
            id={programId}
            value={option.program}
            onChange={(e) => {
              const program = e.target.value as CompareProgram;
              onChange({
                ...option,
                program,
                miRatePct: program === "fha" ? DEFAULT_FHA_ANNUAL_MIP_PCT : DEFAULT_PMI_RATE_PCT,
                financeUpfront: program === "fha",
              });
            }}
            className={FIELD}
          >
            {(Object.keys(PROGRAM_LABEL) as CompareProgram[]).map((program) => (
              <option key={program} value={program}>
                {PROGRAM_LABEL[program]}
              </option>
            ))}
          </select>
        </div>
        <Num label="Down payment" suffix="%" step={0.5} max={100} value={option.downPct} onChange={(downPct) => onChange({ ...option, downPct })} />
        <Num label="Rate (example)" suffix="%" step={0.125} max={25} value={option.ratePct} onChange={(ratePct) => onChange({ ...option, ratePct })} />
        <div className="col-span-2">
          <Num label="Mortgage insurance, % of loan a year (example)" suffix="%" step={0.05} max={5} value={option.miRatePct} onChange={(miRatePct) => onChange({ ...option, miRatePct })} />
        </div>
        {fha ? (
          <label htmlFor={financeId} className="col-span-2 flex min-h-[44px] items-center gap-2 text-sm font-medium text-slate-700">
            <input id={financeId} type="checkbox" checked={option.financeUpfront} onChange={(e) => onChange({ ...option, financeUpfront: e.target.checked })} className="h-5 w-5" />
            Add the {FHA_UPFRONT_MIP_PCT}% upfront premium to the loan
          </label>
        ) : null}
      </div>

      <div className="mt-4 border-t border-slate-200 pt-3" aria-live="polite">
        <p className="text-sm font-semibold text-slate-600">Estimated monthly payment</p>
        <p className="text-3xl font-bold text-violet-800">{formatUsd(result.total)}</p>
        {index > 0 ? <Delta amount={result.total - base.total} suffix="/mo" /> : <span className="text-xs text-slate-500">the option others are compared with</span>}

        <table className="mt-3 w-full text-sm">
          <caption className="sr-only">Estimated monthly payment breakdown for option {LETTERS[index]}</caption>
          <tbody>
            {rows.map(([name, amount]) => (
              <tr key={name} className="border-t border-slate-200">
                <th scope="row" className="py-1.5 pr-2 text-left font-medium text-slate-700">
                  {name}
                </th>
                <td className="py-1.5 text-right font-semibold text-slate-900">{amount}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-700">Loan amount</dt>
            <dd className="font-semibold text-slate-900">{formatUsd(result.financedLoan)}</dd>
          </div>
          {fha ? (
            <div className="flex justify-between gap-2">
              <dt className="text-slate-700">Upfront premium ({option.financeUpfront ? "in the loan" : "paid at closing"})</dt>
              <dd className="font-semibold text-slate-900">{formatUsd(result.upfrontMip)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-2">
            <dt className="text-slate-700">Est. cash to close</dt>
            <dd className="font-semibold text-slate-900">{formatUsd(result.cashToClose)}</dd>
          </div>
          {index > 0 ? (
            <div className="text-right">
              <Delta amount={result.cashToClose - base.cashToClose} suffix=" cash" />
            </div>
          ) : null}
        </dl>
      </div>
    </section>
  );
}

/**
 * The calculator's "Compare 3 options" tab: one home, three ways to finance it, side by side.
 * On the embedded calculator a loan officer can copy a link that opens this exact comparison.
 */
export function LoanCompare({
  initial,
  source,
  shareBranding,
}: {
  initial: CompareState;
  source: string;
  /** Set on /embed/calculator: the copy-link button carries this name and NMLS number. */
  shareBranding?: { name?: string; nmls?: string };
}) {
  const [shared, setShared] = useState<CompareShared>(initial.shared);
  const [options, setOptions] = useState<CompareState["options"]>(initial.options);
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const termId = useId();
  const results = useMemo(() => compareAll({ shared, options }), [shared, options]);
  const set = (patch: Partial<CompareShared>) => setShared((current) => ({ ...current, ...patch }));

  const copyLink = async () => {
    const params = compareToParams({ shared, options });
    if (shareBranding?.name) params.set("name", shareBranding.name);
    if (shareBranding?.nmls) params.set("nmls", shareBranding.nmls);
    const url = `${window.location.origin}/embed/calculator?${params}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
    // Only that a link was copied: never the numbers.
    track("calculator_compare_link_copied", { source });
  };

  return (
    <div className="mt-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Num label="Home price" prefix="$" step={5000} value={shared.homePrice} onChange={(homePrice) => set({ homePrice })} />
        <Num label="Property tax, % of price a year" suffix="%" step={0.05} max={10} value={shared.taxRatePct} onChange={(taxRatePct) => set({ taxRatePct })} />
        <Num label="Home insurance, % of price a year" suffix="%" step={0.05} max={10} value={shared.insuranceRatePct} onChange={(insuranceRatePct) => set({ insuranceRatePct })} />
        <Num label="HOA dues a month" prefix="$" step={25} value={shared.hoaMonthly} onChange={(hoaMonthly) => set({ hoaMonthly })} />
        <Num label="Closing costs, % of price" suffix="%" step={0.25} max={15} value={shared.closingCostPct} onChange={(closingCostPct) => set({ closingCostPct })} />
        <div>
          <label htmlFor={termId} className={LABEL}>
            Loan term
          </label>
          <select id={termId} value={shared.termYears} onChange={(e) => set({ termYears: Number(e.target.value) })} className={FIELD}>
            <option value={30}>30-year fixed</option>
            <option value={15}>15-year fixed</option>
          </select>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {options.map((option, index) => (
          <OptionCard
            key={LETTERS[index]}
            index={index}
            option={option}
            result={results[index]}
            base={results[0]}
            termYears={shared.termYears}
            onChange={(next) => setOptions((current) => current.map((item, i) => (i === index ? next : item)) as CompareState["options"])}
          />
        ))}
      </div>

      {shareBranding ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
          <button type="button" onClick={copyLink} className="min-h-[44px] rounded-full bg-violet-700 px-5 py-2 text-sm font-bold text-white hover:bg-violet-800">
            Copy a link to this comparison
          </button>
          <p role="status" className="text-sm text-slate-700">
            {copied === "copied" ? "Link copied. Anyone who opens it sees these same numbers." : copied === "failed" ? "Could not copy. Your browser blocked it." : ""}
          </p>
        </div>
      ) : null}

      <p className="mt-6 text-xs leading-relaxed text-slate-600">
        A sample comparison from numbers typed into this page, not a rate quote, rate lock, APR disclosure, loan offer or credit decision. The
        interest rates and mortgage insurance percentages are examples to edit, not current or available rates. FHA figures assume a{" "}
        {FHA_UPFRONT_MIP_PCT}% upfront premium and an annual premium on the starting loan amount; conventional PMI is estimated only under{" "}
        {PMI_DOWN_PAYMENT_THRESHOLD_PCT}% down and usually comes off as the loan is paid down. Cash to close is the down payment plus estimated
        closing costs and leaves out prepaid items and credits. Real figures depend on the property, the borrower and the lender.
      </p>
    </div>
  );
}
