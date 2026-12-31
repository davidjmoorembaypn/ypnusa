"use client";

import { useState } from "react";
import { formatUsd } from "@/lib/format";
import { DEFAULT_STR_COUNTED_PCT, dscrMeaning, formatDscr, shortTermRental, type ShortTermRentalInput } from "@/lib/niche-calc";
import { NumberField, ResultRow } from "./fields";

const START: ShortTermRentalInput = {
  price: 400_000,
  downPaymentPct: 25,
  ratePct: 7,
  termYears: 30,
  nightlyRate: 225,
  occupancyPct: 60,
  countedPct: DEFAULT_STR_COUNTED_PCT,
  yearlyTaxes: 4_800,
  yearlyInsurance: 2_400,
  monthlyHoa: 0,
  monthlyOperating: 1_100,
};

const HEADING = "text-sm font-bold uppercase tracking-wide text-violet-800";

export function ShortTermRentalCalculator() {
  const [input, setInput] = useState(START);
  const set = (field: keyof ShortTermRentalInput) => (value: number) => setInput((current) => ({ ...current, [field]: value }));
  const result = shortTermRental(input);
  const flow = Math.round(result.monthlyCashFlow);

  return (
    <div className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8 lg:grid-cols-2 lg:items-start">
      <div className="space-y-6">
        <section className="space-y-4" aria-label="The rental income">
          <h3 className={HEADING}>The rental income</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Average nightly rate" prefix="$" value={input.nightlyRate} onChange={set("nightlyRate")} />
            <NumberField label="Nights booked" suffix="% of the year" max={100} value={input.occupancyPct} onChange={set("occupancyPct")} />
          </div>
          <NumberField
            label="Share of the income a lender counts"
            suffix="%"
            max={100}
            value={input.countedPct}
            onChange={set("countedPct")}
            hint="80% is one lender's published figure for a purchase. Others count more, less, or only long-term rent."
          />
        </section>
        <section className="space-y-4" aria-label="The home and the loan">
          <h3 className={HEADING}>The home and the loan</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Price" prefix="$" value={input.price} onChange={set("price")} />
            <NumberField label="Down payment" suffix="%" max={100} value={input.downPaymentPct} onChange={set("downPaymentPct")} />
            <NumberField label="Interest rate (example)" suffix="%" max={25} value={input.ratePct} onChange={set("ratePct")} hint="Made up. Not a rate anyone is offering." />
            <NumberField label="Loan length" suffix="years" max={40} value={input.termYears} onChange={set("termYears")} />
          </div>
        </section>
        <section className="space-y-4" aria-label="The costs">
          <h3 className={HEADING}>The costs</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Property taxes a year" prefix="$" value={input.yearlyTaxes} onChange={set("yearlyTaxes")} />
            <NumberField label="Insurance a year" prefix="$" value={input.yearlyInsurance} onChange={set("yearlyInsurance")} />
            <NumberField label="HOA dues a month" prefix="$" value={input.monthlyHoa} onChange={set("monthlyHoa")} />
            <NumberField label="Running costs a month" prefix="$" value={input.monthlyOperating} onChange={set("monthlyOperating")} hint="Cleaning, supplies, booking site and manager fees, utilities." />
          </div>
        </section>
      </div>
      <div className="rounded-2xl bg-violet-50 p-5 sm:p-6 lg:sticky lg:top-24" aria-live="polite">
        <p className="text-sm font-semibold text-violet-900">DSCR (income compared with the payment)</p>
        <p className="mt-1 text-4xl font-bold tabular-nums text-slate-900" data-testid="dscr">
          {result.dscr === null ? "–" : formatDscr(result.dscr)}
        </p>
        {result.dscr === null ? null : <p className="mt-2 text-sm leading-6 text-slate-800">{dscrMeaning(result.dscr)}</p>}
        <dl className="mt-5 divide-y divide-violet-200 border-t border-violet-200">
          <ResultRow label="Booking income a month" value={formatUsd(result.monthlyGross)} />
          <ResultRow label={`Counted by the lender (${input.countedPct}%)`} value={formatUsd(result.monthlyCounted)} />
          <ResultRow label="Loan payment (principal and interest)" value={formatUsd(result.principalAndInterest)} />
          <ResultRow label="With taxes, insurance and HOA" value={formatUsd(result.monthlyPayment)} strong />
          <ResultRow label="Left after payment and running costs" value={flow < 0 ? `-${formatUsd(-flow)}` : formatUsd(flow)} strong />
          <ResultRow
            label="Nights booked to cover the payment"
            value={result.breakEvenOccupancyPct === null ? "More than a full year" : `${Math.ceil(result.breakEvenOccupancyPct)}% of the year`}
          />
        </dl>
        <p className="mt-4 text-xs leading-5 text-slate-700">
          An estimate from the numbers you typed. It is not a rate quote or a decision about a loan. Real bookings change with the season and with local rules.
        </p>
      </div>
    </div>
  );
}
