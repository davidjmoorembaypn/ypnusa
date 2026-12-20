import zlib from "node:zlib";
import { US_STATES } from "@/content/us-states";
import { LOAN_LIMIT_COUNTY_GZ_BASE64 } from "@/content/loan-limits-data.generated";
import { ZIP_COUNTY_GZ_BASE64 } from "@/lib/geo/zip-county.generated";

/**
 * County conforming loan limits for 2026 and 2027 (FHFA) and the ZIP-to-county table (Census). Server-only: the
 * data modules are several hundred KB, so never import this from a client component.
 *
 * FHFA publishes the conforming limit for each county. HUD sets the FHA limit for each county separately, between a
 * floor and a ceiling, and publishes it only in its own lookup, so this module carries the FHA floor and ceiling and
 * never a county FHA figure.
 */

export const LOAN_LIMITS_HUB_PATH = "/mortgage-loans/loan-limits";
export const LOAN_LIMITS_FUNNEL_SOURCE = "loan-limits";
export const LOAN_LIMITS_CHECKED_ON = "2026-12-20";
export const LOAN_LIMIT_YEARS = [2026, 2027] as const;
export type LoanLimitYear = (typeof LOAN_LIMIT_YEARS)[number];

export const LOAN_LIMIT_SOURCES = {
  fhfa: { name: "FHFA conforming loan limit values", url: "https://www.fhfa.gov/data/conforming-loan-limit" },
  fhfaCounty2026: { name: "FHFA 2026 county loan limit list", url: "https://www.fhfa.gov/document/d/cll/fullcountyloanlimitlist2026_hera-based_final_flat.csv" },
  fhfaCounty2027: { name: "FHFA 2027 county loan limit list", url: "https://www.fhfa.gov/document/d/cll/fullcountyloanlimitlist2027_hera-based_final_flat.csv" },
  hud: { name: "HUD FHA mortgage limits lookup", url: "https://entp.hud.gov/idapp/html/hicostlook.cfm" },
  census: { name: "U.S. Census Bureau ZCTA-to-county relationship file (2020)", url: "https://www.census.gov/geographies/reference-files/time-series/geo/relationship-files.2020.html" },
} as const;

/** One-unit FHA "floor" (65% of the conforming baseline) from HUD's annual announcement. */
export const FHA_FLOOR_ONE_UNIT: Record<LoanLimitYear, number> = { 2026: 541_287, 2027: 556_010 };

export interface CountyLimits {
  fips: string;
  state: string;
  name: string;
  /** One- to four-unit conforming limits. */
  y2026: readonly [number, number, number, number];
  y2027: readonly [number, number, number, number];
}

export const LOAN_LIMIT_STATES: ReadonlyArray<{ code: string; name: string; slug: string }> = [
  ...US_STATES,
  { code: "DC", name: "District of Columbia", slug: "district-of-columbia" },
].sort((a, b) => a.name.localeCompare(b.name));

export const getLoanLimitState = (slug: string) => LOAN_LIMIT_STATES.find((s) => s.slug === slug);
export const loanLimitStatePath = (s: { slug: string }) => `${LOAN_LIMITS_HUB_PATH}/${s.slug}`;

let counties: CountyLimits[] | null = null;
let byFips: Map<string, CountyLimits> | null = null;
let zipCounty: Map<string, Array<{ fips: string; percent: number }>> | null = null;

const gunzip = (b64: string) => zlib.gunzipSync(Buffer.from(b64, "base64")).toString("utf8");

export function allCounties(): CountyLimits[] {
  if (counties) return counties;
  counties = gunzip(LOAN_LIMIT_COUNTY_GZ_BASE64)
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const f = line.split("|");
      const n = f.slice(3).map(Number);
      return { fips: f[0], state: f[1], name: f[2], y2026: [n[0], n[1], n[2], n[3]], y2027: [n[4], n[5], n[6], n[7]] } as CountyLimits;
    });
  byFips = new Map(counties.map((c) => [c.fips, c]));
  return counties;
}

export const getCounty = (fips: string) => (allCounties(), byFips!.get(fips));
export const countiesForState = (code: string) => allCounties().filter((c) => c.state === code).sort((a, b) => a.name.localeCompare(b.name));

const limit = (c: CountyLimits, year: LoanLimitYear, units: 1 | 2 | 3 | 4) => (year === 2026 ? c.y2026 : c.y2027)[units - 1];
export { limit as countyLimit };

/** The national baseline (the limit in most counties) and the usual high-cost limit (ceiling), per unit count. */
const nationalCache = new Map<LoanLimitYear, Array<{ units: 1 | 2 | 3 | 4; baseline: number; ceiling: number; max: number }>>();
export function nationalLimits(year: LoanLimitYear) {
  const hit = nationalCache.get(year);
  if (hit) return hit;
  const all = allCounties();
  const out = ([1, 2, 3, 4] as const).map((units) => {
    const values = all.map((c) => limit(c, year, units));
    const baseline = Math.min(...values);
    // The usual high-cost limit (150% of the baseline) is the most common value above the baseline; a few counties, such as
    // Maui in Hawaii, are set higher.
    const freq = new Map<number, number>();
    for (const v of values) if (v > baseline) freq.set(v, (freq.get(v) ?? 0) + 1);
    const ceiling = [...freq].sort((a, b) => b[1] - a[1])[0]?.[0] ?? baseline;
    return { units, baseline, ceiling, max: Math.max(...values) };
  });
  nationalCache.set(year, out);
  return out;
}

export const isAboveBaseline = (c: CountyLimits, year: LoanLimitYear) => limit(c, year, 1) > nationalLimits(year)[0].baseline;

export function stateSummary(code: string) {
  const list = countiesForState(code);
  const base = { 2026: nationalLimits(2026)[0].baseline, 2027: nationalLimits(2027)[0].baseline };
  const above = (y: LoanLimitYear) => list.filter((c) => limit(c, y, 1) > base[y]);
  const top = [...list].sort((a, b) => limit(b, 2027, 1) - limit(a, 2027, 1) || a.name.localeCompare(b.name))[0];
  return { counties: list.length, above2026: above(2026).length, above2027: above(2027).length, top };
}

/** Only states where at least one county sits above the baseline get an indexable page; the rest are one identical table. */
export const isLoanLimitStateIndexable = (code: string) => {
  const s = stateSummary(code);
  return s.above2026 > 0 || s.above2027 > 0;
};

/** Counties a ZIP code area covers, largest share of land first. Null when the ZIP code is not in the Census file. */
export function countiesForZip(zip: string): Array<{ county: CountyLimits | null; fips: string; percent: number }> | null {
  if (!zipCounty) {
    zipCounty = new Map();
    for (const line of gunzip(ZIP_COUNTY_GZ_BASE64).split("\n")) {
      const [z, rest] = line.split("|");
      if (!z || !rest) continue;
      zipCounty.set(z, rest.split(",").map((p) => ({ fips: p.split(":")[0], percent: Number(p.split(":")[1]) })));
    }
  }
  const rows = zipCounty.get(zip);
  if (!rows) return null;
  return rows.map((r) => ({ ...r, county: getCounty(r.fips) ?? null }));
}

export const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
