import Link from "next/link";
import { HMDA_SOURCE_URL } from "@/content/market-report";
import { formatTrendChange, formatTrendValue, zipMarketTrend, type TrendRow } from "@/lib/zip-market-trend";
import { Card } from "./dashboard-shell";

/**
 * Server component: how closed home loans changed year over year in the county or metro area a
 * ZIP code sits in. Past years only; the copy never predicts.
 */

function Bars({ row }: { row: TrendRow }) {
  const max = Math.max(row.before, row.after) || 1;
  const width = (n: number) => `${Math.max(4, Math.round((n / max) * 100))}%`;
  return (
    <div className="mt-2 space-y-1" aria-hidden="true">
      <div className="h-2 rounded-full bg-slate-300" style={{ width: width(row.before) }} />
      <div className="h-2 rounded-full bg-violet-600" style={{ width: width(row.after) }} />
    </div>
  );
}

/** Green and red only where up is plainly more lending. A rate such as denials stays neutral. */
function changeTone(row: TrendRow): string {
  if (row.unit === "percent" || row.change === null || row.change === 0) return "text-slate-900";
  return row.change > 0 ? "text-emerald-700" : "text-rose-700";
}

export function ZipMarketTrendCard({ zip, ownZip }: { zip?: string; ownZip?: string | null }) {
  const valid = zip && /^\d{5}$/.test(zip) ? zip : null;
  const trend = valid ? zipMarketTrend(valid) : null;

  return (
    <Card title="Where your market has been heading">
      <p className="text-sm text-slate-600">
        Year-over-year changes in closed home loans for the area around a ZIP code, from public federal (HMDA)
        records. These are past years side by side, not a forecast.
      </p>

      <form method="get" className="mt-4 flex flex-wrap items-center gap-3">
        <label htmlFor="trend-zip" className="sr-only">ZIP code</label>
        <input
          id="trend-zip"
          name="zip"
          defaultValue={valid ?? ""}
          placeholder="ZIP code"
          inputMode="numeric"
          pattern="\d{5}"
          maxLength={5}
          required
          className="rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none"
        />
        <button type="submit" className="rounded-full bg-violet-700 px-5 py-2 text-sm font-semibold text-white">
          Show the trend
        </button>
        {ownZip && ownZip !== valid ? (
          <Link href={`?zip=${ownZip}`} className="text-sm font-semibold text-violet-700 underline underline-offset-4">
            Back to my ZIP code, {ownZip}
          </Link>
        ) : null}
      </form>

      {zip && !valid ? <p className="mt-4 text-sm text-rose-700">Enter a 5-digit ZIP code.</p> : null}

      {trend && trend.scope === "none" ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          We do not have year-over-year loan records for the area around {trend.zip}
          {trend.place ? ` (${trend.place})` : ""} yet. Today the records cover eight Central Valley counties and the
          main cities of the 100 largest metro areas.{" "}
          <Link href="/markets/metro" className="font-semibold text-violet-700 underline underline-offset-4">
            See the metro areas we cover
          </Link>
          .
        </p>
      ) : null}

      {trend && trend.scope !== "none" ? (
        <div className="mt-5 space-y-6">
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <span className="font-semibold text-slate-900">
              {trend.zip}
              {trend.place ? `, ${trend.place}` : ""}
            </span>{" "}
            is in <span className="font-semibold text-slate-900">{trend.areaName}</span>. Federal loan records are not
            published by ZIP code, so every figure below is for the whole {trend.scope === "county" ? "county" : "metro area"}.
          </p>

          {trend.takeaways.length ? (
            <div>
              <h3 className="text-sm font-semibold text-slate-900">The biggest moves</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {trend.takeaways.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {trend.periods.map((p) => (
            <section key={`${p.fromYear}-${p.toYear}`} aria-label={`${p.fromYear} to ${p.toYear}`}>
              <h3 className="text-sm font-semibold text-slate-900">
                {p.fromYear} to {p.toYear}
              </h3>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2">
                {p.rows.map((r) => (
                  <li key={r.label} className="rounded-xl border border-slate-200 p-3">
                    <p className="text-sm text-slate-600">{r.label}</p>
                    <p className={`text-xl font-semibold ${changeTone(r)}`}>{formatTrendChange(r)}</p>
                    <p className="text-sm text-slate-700">
                      {formatTrendValue(r.before, r.unit)} in {p.fromYear}, {formatTrendValue(r.after, r.unit)} in {p.toYear}
                    </p>
                    <Bars row={r} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <p className="text-xs leading-5 text-slate-600">
            Source:{" "}
            <a href={HMDA_SOURCE_URL} className="underline" rel="noopener">
              CFPB / FFIEC HMDA Data Browser
            </a>
            , closed (originated) loans, all reporting lenders
            {trend.fetchedOn ? `, retrieved ${trend.fetchedOn}` : ""}. Grey bar is the earlier year, purple the later
            one. Past results do not predict future lending, and nothing here is a promise of leads or loans.
            {trend.reportPath ? (
              <>
                {" "}
                <Link href={trend.reportPath} className="font-semibold text-violet-700 underline underline-offset-4">
                  See the full report for {trend.areaName}
                </Link>
                .
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </Card>
  );
}
