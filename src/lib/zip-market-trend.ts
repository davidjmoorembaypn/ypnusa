/**
 * "Where your market has been heading" for one ZIP code: year-over-year changes in closed home
 * loans for the area the ZIP code sits in, from public HMDA records already in this repo.
 *
 * Federal loan data is not published by ZIP code, so the figures are for the county (the eight
 * Central Valley report counties) or the metro area (the 100 largest). The result always names
 * which one, and a ZIP code in neither gets `scope: "none"` rather than a borrowed number.
 *
 * These are past years set side by side. Nothing here is a forecast: the wording says "rose" and
 * "fell", never "will", and callers must keep it that way.
 */
import { zipPlace } from "@/lib/geo/zip-geo";
import { zipAreaRow } from "@/lib/area-data";
import { metroAreaForZip } from "@/lib/metro-area-zips";
import {
  DATA_FETCHED_ON,
  REPORT_COUNTIES,
  UPDATE_FETCHED_ON,
  averageLoan,
  formatChange,
  formatCount,
  formatDollars,
  percentChange,
  type CountyYear,
} from "@/content/market-report";
import { METRO_AREA_DATA_FETCHED_ON } from "@/content/metro-areas-data";
import { metroAreaData, metroAreaPath } from "@/content/metro-areas";
import { HOT_MARKET_DATA_FETCHED_ON, HOT_MARKET_PREV_YEAR, HOT_MARKET_YEAR, purposeGrowth } from "@/content/hot-markets";

export type TrendUnit = "loans" | "dollars" | "percent";

export interface TrendRow {
  label: string;
  before: number;
  after: number;
  /** Percent change, one decimal. For "percent" rows this is the change in percentage points. */
  change: number | null;
  unit: TrendUnit;
}

export interface TrendPeriod {
  fromYear: number;
  toYear: number;
  rows: TrendRow[];
}

export interface ZipMarketTrend {
  zip: string;
  /** "Visalia, CA", when the ZIP code is in the dataset. */
  place: string | null;
  scope: "county" | "metro" | "none";
  /** "Tulare County, CA" or "Boise City, ID metro area". */
  areaName: string | null;
  /** Newest period first. */
  periods: TrendPeriod[];
  /** Plain sentences built only from the rows above. */
  takeaways: string[];
  /** Public page with the full figures for the area, if there is one. */
  reportPath: string | null;
  fetchedOn: string | null;
}

const row = (label: string, before: number, after: number, unit: TrendUnit = "loans"): TrendRow => ({
  label,
  before,
  after,
  unit,
  change: unit === "percent" ? Math.round((after - before) * 10) / 10 : percentChange(before, after),
});

function countyRows(before: CountyYear, after: CountyYear): TrendRow[] {
  const refi = (y: CountyYear) => y.purposes.refinance.count + y.purposes.cashOutRefinance.count;
  return [
    row("Home loans closed", before.total.count, after.total.count),
    row("Purchase loans", before.purposes.purchase.count, after.purposes.purchase.count),
    row("Refinance loans (cash-out included)", refi(before), refi(after)),
    row("FHA loans", before.loanTypes.fha.count, after.loanTypes.fha.count),
    row("VA loans", before.loanTypes.va.count, after.loanTypes.va.count),
    row("Average purchase loan", averageLoan(before.purposes.purchase), averageLoan(after.purposes.purchase), "dollars"),
  ];
}

export function formatTrendValue(value: number, unit: TrendUnit): string {
  if (unit === "dollars") return formatDollars(value);
  if (unit === "percent") return `${value}%`;
  return formatCount(value);
}

export function formatTrendChange(r: TrendRow): string {
  if (r.unit !== "percent") return formatChange(r.change);
  if (r.change === null) return "n/a";
  return `${r.change > 0 ? "+" : ""}${r.change} pts`;
}

function sentence(r: TrendRow, p: TrendPeriod): string | null {
  if (r.change === null) return null;
  const span = `from ${p.fromYear} to ${p.toYear}`;
  const values = `(${formatTrendValue(r.before, r.unit)} to ${formatTrendValue(r.after, r.unit)})`;
  const subject = r.unit === "loans" ? r.label : `The ${r.label.charAt(0).toLowerCase()}${r.label.slice(1)}`;
  if (r.change === 0) return `${subject} ${r.unit === "loans" ? "were" : "was"} level ${span} ${values}.`;
  const verb = r.change > 0 ? "rose" : "fell";
  const size = r.unit === "percent" ? `${Math.abs(r.change)} percentage points` : `${Math.abs(r.change)}%`;
  return `${subject} ${verb} ${size} ${span} ${values}.`;
}

/** The three largest moves in the newest period, biggest first. */
function takeawaysFor(periods: TrendPeriod[]): string[] {
  const newest = periods[0];
  if (!newest) return [];
  return [...newest.rows]
    .filter((r) => r.change !== null)
    .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0))
    .slice(0, 3)
    .flatMap((r) => sentence(r, newest) ?? []);
}

export function zipMarketTrend(zip: string): ZipMarketTrend | null {
  if (!/^\d{5}$/.test(zip)) return null;
  const where = zipPlace(zip);
  const place = where ? `${where.city}, ${where.state}` : null;
  const none: ZipMarketTrend = { zip, place, scope: "none", areaName: null, periods: [], takeaways: [], reportPath: null, fetchedOn: null };

  const fips = zipAreaRow(zip)?.countyFips;
  const county = fips ? REPORT_COUNTIES.find((c) => c.fips === fips) : undefined;
  if (county) {
    const periods: TrendPeriod[] = [];
    const latest = county.years[2025];
    if (latest) periods.push({ fromYear: 2024, toYear: 2025, rows: countyRows(county.years[2024], latest) });
    periods.push({ fromYear: 2023, toYear: 2024, rows: countyRows(county.years[2023], county.years[2024]) });
    return {
      zip,
      place,
      scope: "county",
      areaName: `${county.name}, ${county.stateCode}`,
      periods,
      takeaways: takeawaysFor(periods),
      reportPath: `/research/${county.slug}`,
      fetchedOn: latest ? UPDATE_FETCHED_ON : DATA_FETCHED_ON,
    };
  }

  const metro = where ? metroAreaForZip(where) : undefined;
  if (!metro) return none;
  const periods: TrendPeriod[] = [];
  const data = metroAreaData(metro);
  const growth = purposeGrowth(metro);
  if (growth) {
    periods.push({
      fromYear: HOT_MARKET_PREV_YEAR,
      toYear: HOT_MARKET_YEAR,
      rows: [
        row("Purchase loans", growth.purchasePrev, growth.purchaseNow),
        row("Refinance loans (cash-out included)", growth.refiPrev, growth.refiNow),
        row("Average purchase loan", averageLoan(data.y2024.purposes.purchase), growth.avgPurchaseLoan, "dollars"),
      ],
    });
  }
  // HMDA metro areas were redrawn for 2024; only compare with 2023 where the area is the same.
  if (data.y2023 && data.comparableTo2023) {
    const denial = (a: typeof data.y2024.actions) => {
      const decided = a.originated.count + a.approvedNotAccepted.count + a.denied.count;
      return decided ? Math.round((a.denied.count / decided) * 1000) / 10 : 0;
    };
    periods.push({
      fromYear: 2023,
      toYear: 2024,
      rows: [
        row("Home loans closed", data.y2023.actions.originated.count, data.y2024.actions.originated.count),
        row("Share of decided applications denied", denial(data.y2023.actions), denial(data.y2024.actions), "percent"),
      ],
    });
  }
  if (!periods.length) return none;
  return {
    zip,
    place,
    scope: "metro",
    areaName: `${metro.name} metro area`,
    periods,
    takeaways: takeawaysFor(periods),
    reportPath: metroAreaPath(metro),
    fetchedOn: growth ? HOT_MARKET_DATA_FETCHED_ON : METRO_AREA_DATA_FETCHED_ON,
  };
}
