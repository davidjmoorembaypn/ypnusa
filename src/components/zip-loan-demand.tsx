/**
 * Two blocks under a ZIP code check, both fed by /api/territory/check:
 * - ZipLoanDemandCard: home loans closed in the county or metro area (src/lib/zip-loan-demand.ts).
 *   Market demand, and labeled as that so nobody reads it as YPN USA's own traffic.
 * - ZipSearchTrafficCard: how often Google showed the ZIP code's page (src/lib/zip-search-traffic.ts).
 *   The server sends it only when the owner has switched it on.
 * Plain markup, no hooks. Types are repeated here because those modules are server-only.
 */

interface Figure {
  label: string;
  value: number;
  unit: string;
}

export interface ZipLoanDemandView {
  areaName: string;
  year: number;
  figures: Figure[];
  reportPath: string | null;
  note: string;
}

export interface ZipSearchTrafficView {
  state: "shown" | "not_shown" | "not_open";
  impressions: number;
  clicks: number;
  startDate: string;
  endDate: string;
}

const isRecord = (raw: unknown): raw is Record<string, unknown> => Boolean(raw) && typeof raw === "object";

/** Reads the API's `loanDemand` field defensively: without its area, year and note it is not shown. */
export function toLoanDemandView(raw: unknown): ZipLoanDemandView | null {
  if (!isRecord(raw) || typeof raw.areaName !== "string" || typeof raw.year !== "number" || typeof raw.note !== "string" || !raw.note || !Array.isArray(raw.figures)) return null;
  const figures = raw.figures.filter(
    (item): item is Figure => isRecord(item) && typeof item.label === "string" && typeof item.unit === "string" && typeof item.value === "number" && item.value > 0,
  );
  if (!figures.length) return null;
  const reportPath = typeof raw.reportPath === "string" && raw.reportPath.startsWith("/") ? raw.reportPath : null;
  return { areaName: raw.areaName, year: raw.year, figures, reportPath, note: raw.note };
}

export function toSearchTrafficView(raw: unknown): ZipSearchTrafficView | null {
  if (!isRecord(raw)) return null;
  const { state, impressions, clicks, startDate, endDate } = raw;
  if (state !== "shown" && state !== "not_shown" && state !== "not_open") return null;
  if (typeof impressions !== "number" || typeof clicks !== "number" || typeof startDate !== "string" || typeof endDate !== "string") return null;
  return { state, impressions, clicks, startDate, endDate };
}

const show = ({ value, unit }: Figure) => (unit === "dollars" ? `$${Math.round(value).toLocaleString("en-US")}` : value.toLocaleString("en-US"));

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

export function ZipLoanDemandCard({ demand, className = "" }: { demand: ZipLoanDemandView | null; className?: string }) {
  if (!demand) return null;
  return (
    <div className={`${className} rounded-xl border border-slate-200 bg-white p-3`}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-700">Local home loan market</p>
      <p className="mt-1 text-sm text-slate-800">
        Home loans closed across {demand.areaName} in {demand.year}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
        {demand.figures.map((figure) => (
          <div key={figure.label}>
            <dt className="text-xs text-slate-600">{figure.label}</dt>
            <dd className="text-sm font-bold text-slate-900">{show(figure)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs leading-snug text-slate-600">{demand.note}</p>
      {demand.reportPath ? (
        <a href={demand.reportPath} className="mt-1 inline-flex min-h-[32px] items-center text-xs font-semibold text-violet-800 underline underline-offset-2">
          See the full {demand.areaName} figures
        </a>
      ) : null}
    </div>
  );
}

export function ZipSearchTrafficCard({ zip, traffic, className = "" }: { zip: string; traffic: ZipSearchTrafficView | null; className?: string }) {
  if (!traffic) return null;
  const dates = `${day(traffic.startDate)} to ${day(traffic.endDate)}`;
  const times = (count: number, word: string) => `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;
  return (
    <div className={`${className} rounded-xl border border-slate-200 bg-white p-3`}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-700">This ZIP code&apos;s page on Google</p>
      <p className="mt-1 text-sm text-slate-800">
        {traffic.state === "shown"
          ? `Google showed the YPN USA page for ${zip} ${times(traffic.impressions, "time")}, and it got ${times(traffic.clicks, "click")}.`
          : traffic.state === "not_shown"
            ? `Google has not shown the YPN USA page for ${zip} in these dates.`
            : `No Google data yet. The YPN USA page for ${zip} opens to Google once a loan officer claims the ZIP code.`}
      </p>
      <p className="mt-2 text-xs leading-snug text-slate-600">
        {traffic.state === "not_open" ? `Checked ${dates}.` : `${dates}.`} Source: Google Search Console. Past numbers, not a promise of future traffic.
      </p>
    </div>
  );
}
