"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { formatUsd } from "@/lib/format";
import { PIPELINE_DEFAULTS, buildPipelinePlan, parseAmount, type PipelineInputs } from "@/lib/lo-pipeline";
import { track } from "@/lib/track";

const FIELD =
  "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";

type Key = keyof PipelineInputs;

const FIELDS: ReadonlyArray<{ key: Key; label: string; hint: string; prefix?: string; suffix?: string }> = [
  { key: "incomeGoal", label: "Your yearly income goal", hint: "From closed loans", prefix: "$" },
  { key: "loanAmount", label: "Average loan amount", hint: "Your typical file", prefix: "$" },
  { key: "bps", label: "Your comp per loan", hint: "Basis points (100 = 1%)", suffix: "bps" },
  { key: "closeRatePct", label: "Leads that close", hint: "Your own close rate", suffix: "%" },
  { key: "costPerLead", label: "Cost per bought lead", hint: "0 if you buy none", prefix: "$" },
];

const withCommas = (n: number) => n.toLocaleString("en-US");

/**
 * Free loan officer income calculator: the visitor's goal and numbers in, loans a year and a
 * month out, free. The lead plan (leads a month and a week, yearly lead spend) unlocks for a work
 * email, saved as a lead (source lo_income_calculator) only with the consent box ticked.
 * All math is in src/lib/lo-pipeline.ts. Nothing here is a forecast or a promise of leads.
 */
export function LoPipelineCalculator({ source }: { source: string }) {
  const baseId = useId();
  const [raw, setRaw] = useState<Record<Key, string>>(() => ({
    incomeGoal: withCommas(PIPELINE_DEFAULTS.incomeGoal),
    loanAmount: withCommas(PIPELINE_DEFAULTS.loanAmount),
    bps: String(PIPELINE_DEFAULTS.bps),
    closeRatePct: String(PIPELINE_DEFAULTS.closeRatePct),
    costPerLead: String(PIPELINE_DEFAULTS.costPerLead),
  }));
  const [touched, setTouched] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "unlocked" | "error">("idle");
  const [error, setError] = useState("");

  const plan = useMemo(
    () =>
      buildPipelinePlan({
        incomeGoal: parseAmount(raw.incomeGoal),
        loanAmount: parseAmount(raw.loanAmount),
        bps: parseAmount(raw.bps),
        closeRatePct: parseAmount(raw.closeRatePct),
        costPerLead: parseAmount(raw.costPerLead),
      }),
    [raw],
  );

  function update(key: Key, value: string) {
    setRaw((prev) => ({ ...prev, [key]: value }));
    if (!touched) {
      setTouched(true);
      track("lo_calculator_edit", { source });
    }
  }

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    if (!plan) return;
    if (!name.trim() || !email.trim()) {
      setError("Enter your name and work email.");
      return;
    }
    if (!consent) {
      setError("Tick the box so we can send you tips and offers.");
      return;
    }
    setState("sending");
    setError("");
    try {
      const response = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          workEmail: email.trim(),
          role: "Loan officer",
          message: `Income calculator: goal ${formatUsd(parseAmount(raw.incomeGoal))}, average loan ${formatUsd(parseAmount(raw.loanAmount))}, ${raw.bps} bps, ${raw.closeRatePct}% close rate, ${formatUsd(parseAmount(raw.costPerLead))} per lead. Needs ${plan.loansPerYear} loans a year, ${plan.leadsPerMonth} leads a month.`,
          source: "lo_income_calculator",
          consent: true,
        }),
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setState("error");
        setError(typeof body?.error === "string" ? body.error : "That didn't go through. Check your email and try again.");
        return;
      }
      setState("unlocked");
      track("lo_calculator_unlocked", { source, loans_per_year: plan.loansPerYear });
    } catch {
      setState("error");
      setError("That didn't go through. Check your connection and try again.");
    }
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-[0_18px_40px_-24px_rgb(15_23_42/0.25)] sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {FIELDS.map((f) => {
          const id = `${baseId}-${f.key}`;
          return (
            <div key={f.key}>
              <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
                {f.label}
              </label>
              <div className="relative">
                {f.prefix ? <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 font-semibold text-slate-500">{f.prefix}</span> : null}
                <input
                  id={id}
                  inputMode="decimal"
                  autoComplete="off"
                  value={raw[f.key]}
                  onChange={(e) => update(f.key, e.target.value)}
                  aria-describedby={`${id}-hint`}
                  className={`${FIELD} ${f.prefix ? "pl-7" : ""} ${f.suffix ? "pr-12" : ""}`}
                />
                {f.suffix ? <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-sm font-semibold text-slate-500">{f.suffix}</span> : null}
              </div>
              <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">{f.hint}</p>
            </div>
          );
        })}
      </div>

      <div aria-live="polite" className="mt-6">
        {plan ? (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                ["You earn per loan", formatUsd(plan.compPerLoan)],
                ["Loans you need a year", withCommas(plan.loansPerYear)],
                ["Loans a month", String(plan.loansPerMonth)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-900">{label}</dt>
                  <dd className="mt-1 text-2xl font-bold text-emerald-950">{value}</dd>
                </div>
              ))}
            </dl>

            {state === "unlocked" ? (
              <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50 p-4 sm:p-5">
                <p className="text-sm font-bold uppercase tracking-wide text-violet-900">Your lead plan</p>
                <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                  {[
                    ["Leads to work a month", withCommas(plan.leadsPerMonth)],
                    ["New conversations a week", withCommas(plan.leadsPerWeek)],
                    ["Yearly cost if you buy them", formatUsd(plan.yearlyLeadSpend)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-violet-200 bg-white px-4 py-3">
                      <dt className="text-xs font-semibold text-slate-700">{label}</dt>
                      <dd className="mt-1 text-xl font-bold text-slate-900">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-sm text-slate-800">
                  {plan.yearlyLeadSpend > 0
                    ? `Buying every lead would cost about ${plan.leadSpendPctOfGoal}% of your income goal. `
                    : ""}
                  Leads you own cost nothing per lead: a local page that ranks for your ZIP code and an assistant that answers
                  borrowers 24/7 keep working while you close loans.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Link
                    href="/#claim"
                    onClick={() => track("lo_calculator_cta", { source, cta: "check_zip" })}
                    className="inline-flex min-h-[48px] items-center rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800"
                  >
                    Check my ZIP code
                  </Link>
                  <Link href="/roi" className="text-sm font-semibold text-violet-800 underline underline-offset-2">
                    How many loans pay for a plan?
                  </Link>
                </div>
                <p className="mt-3 text-xs text-slate-600">
                  Your numbers, your math: an illustration, not a forecast. YPN USA does not promise a number of leads or loans.
                </p>
              </div>
            ) : (
              <form onSubmit={unlock} noValidate className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/70 p-4 sm:p-5">
                <p className="text-base font-semibold text-slate-900">
                  See your lead plan: how many leads a month and conversations a week that takes, and what buying them would cost.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${baseId}-name`} className="block text-sm font-semibold text-slate-700">Name</label>
                    <input id={`${baseId}-name`} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-email`} className="block text-sm font-semibold text-slate-700">Work email</label>
                    <input
                      id={`${baseId}-email`}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={FIELD}
                    />
                  </div>
                </div>
                <label htmlFor={`${baseId}-consent`} className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-800">
                  <input
                    id={`${baseId}-consent`}
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-violet-700"
                  />
                  <span>
                    Yes, YPN USA may email me tips and offers for loan officers. I can unsubscribe anytime. See our{" "}
                    <Link href="/privacy-policy" className="underline">privacy policy</Link>.
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={state === "sending"}
                  className="mt-3 min-h-[48px] w-full rounded-full bg-violet-800 px-6 py-3 text-sm font-bold text-white hover:bg-violet-900 disabled:opacity-50 sm:w-auto"
                >
                  {state === "sending" ? "Building your plan…" : "Show my free lead plan"}
                </button>
                <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p>
              </form>
            )}
          </>
        ) : (
          <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
            Enter a number above zero in each box (close rate up to 100%) to see your plan.
          </p>
        )}
      </div>
    </div>
  );
}
