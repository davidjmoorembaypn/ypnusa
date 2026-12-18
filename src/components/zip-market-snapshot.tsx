/**
 * The local market numbers shown under a ZIP code check: Census median home value, median
 * household income, homeownership and the 60-day move estimate. Plain markup, no hooks, so it
 * works in both server and client components. The figures come from /api/territory/check
 * (src/lib/zip-market.ts and src/lib/zip-demand.ts); the caption is required wherever they show.
 */

export interface ZipMarketView {
  medianHomeValue: number | null;
  homeValueTopCoded: boolean;
  medianHouseholdIncome: number | null;
  incomeTopCoded: boolean;
  ownerSharePct: number | null;
  priceToIncome: number | null;
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Reads the API's `market` field defensively: anything malformed becomes null. */
export function toZipMarketView(raw: unknown): ZipMarketView | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  const view: ZipMarketView = {
    medianHomeValue: num(r.medianHomeValue),
    homeValueTopCoded: r.homeValueTopCoded === true,
    medianHouseholdIncome: num(r.medianHouseholdIncome),
    incomeTopCoded: r.incomeTopCoded === true,
    ownerSharePct: num(r.ownerSharePct),
    priceToIncome: num(r.priceToIncome),
  };
  return view.medianHomeValue === null && view.medianHouseholdIncome === null ? null : view;
}

export function ZipMarketSnapshot({
  market,
  demandTotal,
  tone = "light",
  className = "",
}: {
  market: ZipMarketView | null;
  demandTotal?: number | null;
  tone?: "light" | "dark";
  className?: string;
}) {
  const cells: Array<[string, string]> = [];
  if (market?.medianHomeValue) cells.push(["Median home value", `${usd(market.medianHomeValue)}${market.homeValueTopCoded ? "+" : ""}`]);
  if (market?.medianHouseholdIncome) cells.push(["Median household income", `${usd(market.medianHouseholdIncome)}${market.incomeTopCoded ? "+" : ""}`]);
  if (market?.ownerSharePct !== null && market?.ownerSharePct !== undefined) cells.push(["Homeowners", `${market.ownerSharePct}% of households`]);
  if (demandTotal) cells.push(["Moves in 60 days", `About ${demandTotal.toLocaleString("en-US")} households`]);
  if (!cells.length) return null;

  const dark = tone === "dark";
  return (
    <div className={`${className} rounded-xl border ${dark ? "border-white/15 bg-white/5" : "border-slate-200 bg-white"} p-3`}>
      <p className={`text-[11px] font-bold uppercase tracking-[0.12em] ${dark ? "text-violet-100" : "text-slate-700"}`}>Local market snapshot</p>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
        {cells.map(([label, value]) => (
          <div key={label}>
            <dt className={`text-[11px] ${dark ? "text-white/75" : "text-slate-600"}`}>{label}</dt>
            <dd className={`text-sm font-bold ${dark ? "text-white" : "text-slate-900"}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {market?.priceToIncome ? (
        <p className={`mt-2 text-[12px] ${dark ? "text-white/85" : "text-slate-700"}`}>
          Homes here run about {market.priceToIncome}× the median household income.
        </p>
      ) : null}
      <p className={`mt-2 text-[11px] leading-snug ${dark ? "text-white/70" : "text-slate-600"}`}>
        U.S. Census Bureau ACS 2019-2023 survey medians, not current sale prices.{demandTotal ? " Move figures are an estimate, not a lead count." : ""}
      </p>
    </div>
  );
}
