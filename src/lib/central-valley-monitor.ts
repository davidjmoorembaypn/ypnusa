/**
 * Central Valley housing monitor: new homes authorized and unemployment in eight counties.
 *
 * Census building permits come out monthly and BLS county unemployment follows. The bundled copy
 * (src/content/central-valley-monitor.generated.json) ships with a release. A weekly GitHub job
 * keeps a newer copy on the repo's site-data branch, which the page reads at most once a day, so a
 * new month appears without a release. That copy is checked number by number and ignored if
 * anything about it is off.
 */
import bundled from "@/content/central-valley-monitor.generated.json";
import { REPORT_COUNTIES, type ReportCounty } from "@/content/market-report";

export const MONITOR_PATH = "/research/central-valley-housing-monitor";
export const MONITOR_CSV_PATH = `${MONITOR_PATH}/data.csv`;
export const MONITOR_EMBED_PATH = "/embed/central-valley";
export const MONITOR_PUBLISHED = "2026-12-26";
export const MONITOR_REMOTE_URL = "https://raw.githubusercontent.com/davidjmoorembaypn/ypnusa/site-data/central-valley-monitor.json";
export const PERMITS_SOURCE_URL = "https://www.census.gov/construction/bps/";
export const UNEMPLOYMENT_SOURCE_URL = "https://www.bls.gov/lau/";

/** "YYYY-MM" */
type Month = string;
export interface MonitorData {
  fetchedOn: string;
  /** County FIPS -> [homes in one-unit buildings, homes in buildings with two or more units]. */
  permits: Record<Month, Record<string, readonly number[]>>;
  /** County FIPS -> unemployment rate in percent, not seasonally adjusted. */
  unemployment: Record<Month, Record<string, number>>;
}

const FIPS = REPORT_COUNTIES.map((c) => c.fips);
const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function shiftMonth(month: Month, by: number): Month {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
export const yearBefore = (month: Month): Month => shiftMonth(month, -12);

/** Returns the data only if every county has a sane number in every month. Permit months may not have gaps. */
export function parseMonitor(value: unknown): MonitorData | null {
  if (!isRecord(value) || typeof value.fetchedOn !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value.fetchedOn)) return null;
  const { permits, unemployment } = value;
  if (!isRecord(permits) || !isRecord(unemployment)) return null;
  const permitMonths = Object.keys(permits).sort();
  const rateMonths = Object.keys(unemployment).sort();
  if (permitMonths.length < 24 || rateMonths.length < 13) return null;
  if (![...permitMonths, ...rateMonths].every((m) => MONTH.test(m))) return null;
  if (permitMonths.some((m, i) => i > 0 && m !== shiftMonth(permitMonths[i - 1], 1))) return null;
  const goodPermits = permitMonths.every((m) => {
    const row = permits[m];
    return isRecord(row) && FIPS.every((f) => {
      const pair = row[f];
      return Array.isArray(pair) && pair.length === 2 && pair.every((n) => Number.isInteger(n) && n >= 0 && n < 100_000);
    });
  });
  const goodRates = rateMonths.every((m) => {
    const row = unemployment[m];
    return isRecord(row) && FIPS.every((f) => typeof row[f] === "number" && (row[f] as number) > 0 && (row[f] as number) < 50);
  });
  return goodPermits && goodRates ? (value as unknown as MonitorData) : null;
}

const parsedBundle = parseMonitor(bundled);
if (!parsedBundle) throw new Error("central-valley-monitor.generated.json is not valid");
export const BUNDLED_MONITOR: MonitorData = parsedBundle;

const lastMonth = (byMonth: Record<Month, unknown>): Month => Object.keys(byMonth).sort().at(-1) as Month;

/** The newest valid copy: the weekly one when it is at least as recent, else the bundled one. */
export async function loadMonitor(): Promise<MonitorData> {
  try {
    const res = await fetch(MONITOR_REMOTE_URL, { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(5_000) } as RequestInit);
    if (!res.ok) return BUNDLED_MONITOR;
    const remote = parseMonitor(await res.json());
    if (remote && lastMonth(remote.permits) >= lastMonth(BUNDLED_MONITOR.permits) && lastMonth(remote.unemployment) >= lastMonth(BUNDLED_MONITOR.unemployment)) {
      return remote;
    }
  } catch {
    /** The bundled copy is always good enough to show. */
  }
  return BUNDLED_MONITOR;
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "November 2026" */
export const monthLabel = (month: Month) => `${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
/** "Nov 2026" */
export const monthShort = (month: Month) => `${MONTH_NAMES[Number(month.slice(5)) - 1].slice(0, 3)} ${month.slice(0, 4)}`;

const round1 = (n: number) => Math.round(n * 10) / 10;

export interface MonitorCountyRow {
  fips: string;
  slug: string;
  name: string;
  homes: number;
  homesYearAgo: number;
  single: number;
  multi: number;
  ytd: number;
  ytdPrev: number;
  rate: number;
  /** Rates in the newest month that also has a figure from a year earlier. */
  rateCompare: number;
  rateYearAgo: number;
}

export interface MonitorView {
  fetchedOn: string;
  permitMonth: Month;
  rateMonth: Month;
  /** Newest month with a rate a year earlier. BLS never published October 2025, so this can trail rateMonth. */
  rateCompareMonth: Month;
  rows: MonitorCountyRow[];
  total: Pick<MonitorCountyRow, "homes" | "homesYearAgo" | "single" | "multi" | "ytd" | "ytdPrev">;
  /** Homes authorized in all eight counties, last 13 months, oldest first. */
  trend: Array<{ month: Month; homes: number }>;
}

const homesIn = (data: MonitorData, month: Month, fips: string) => (data.permits[month]?.[fips] ?? [0, 0]).reduce((a, b) => a + b, 0);

function yearToDate(data: MonitorData, through: Month, fips: string): number {
  const year = through.slice(0, 4);
  return Object.keys(data.permits)
    .filter((m) => m.startsWith(year) && m <= through)
    .reduce((n, m) => n + homesIn(data, m, fips), 0);
}

export function monitorView(data: MonitorData): MonitorView {
  const permitMonth = lastMonth(data.permits);
  const rateMonth = lastMonth(data.unemployment);
  const rateCompareMonth =
    Object.keys(data.unemployment).sort().filter((m) => data.unemployment[yearBefore(m)]).at(-1) ?? rateMonth;
  const rows = REPORT_COUNTIES.map((county: ReportCounty): MonitorCountyRow => {
    const [single, multi] = data.permits[permitMonth][county.fips];
    return {
      fips: county.fips,
      slug: county.slug,
      name: county.name,
      single,
      multi,
      homes: single + multi,
      homesYearAgo: homesIn(data, yearBefore(permitMonth), county.fips),
      ytd: yearToDate(data, permitMonth, county.fips),
      ytdPrev: yearToDate(data, yearBefore(permitMonth), county.fips),
      rate: data.unemployment[rateMonth][county.fips],
      rateCompare: data.unemployment[rateCompareMonth][county.fips],
      rateYearAgo: data.unemployment[yearBefore(rateCompareMonth)]?.[county.fips] ?? data.unemployment[rateCompareMonth][county.fips],
    };
  }).sort((a, b) => b.ytd - a.ytd);
  const sum = (key: "homes" | "homesYearAgo" | "single" | "multi" | "ytd" | "ytdPrev") => rows.reduce((n, r) => n + r[key], 0);
  return {
    fetchedOn: data.fetchedOn,
    permitMonth,
    rateMonth,
    rateCompareMonth,
    rows,
    total: { homes: sum("homes"), homesYearAgo: sum("homesYearAgo"), single: sum("single"), multi: sum("multi"), ytd: sum("ytd"), ytdPrev: sum("ytdPrev") },
    trend: Object.keys(data.permits).sort().slice(-13).map((month) => ({ month, homes: FIPS.reduce((n, f) => n + homesIn(data, month, f), 0) })),
  };
}

/** "+0.4" / "-1.7" / "0.0" percentage points. */
export const formatRateChange = (now: number, before: number) => {
  const change = round1(now - before);
  return `${change > 0 ? "+" : ""}${change.toFixed(1)}`;
};

export function monitorCitations(url: string, view: MonitorView): { text: string; html: string } {
  const title = `Central Valley Housing Monitor, ${monthLabel(view.permitMonth)}`;
  return {
    text: `YPN USA. "${title}." U.S. Census Bureau building permits and Bureau of Labor Statistics county unemployment. ${url}`,
    html: `<a href="${url}">${title}</a>, YPN USA summary of Census Bureau and BLS data.`,
  };
}

/** One line per county and month. A rate BLS did not publish is left blank. */
export function monitorCsv(data: MonitorData): string {
  const months = [...new Set([...Object.keys(data.permits), ...Object.keys(data.unemployment)])].sort();
  const rows = months.flatMap((month) =>
    REPORT_COUNTIES.map((c) => {
      const p = data.permits[month]?.[c.fips];
      return [month, c.fips, c.name, p?.[0] ?? "", p?.[1] ?? "", p ? p[0] + p[1] : "", data.unemployment[month]?.[c.fips] ?? ""].join(",");
    }),
  );
  return `${["month,county_fips,county,homes_authorized_single_family,homes_authorized_multifamily,homes_authorized_total,unemployment_rate_pct_not_seasonally_adjusted", ...rows].join("\r\n")}\r\n`;
}
