import zlib from "node:zlib";
import { ZIP_MARKET_GZ_BASE64 } from "@/lib/geo/zip-market-data.generated";

/**
 * Local market snapshot for a ZIP code: median home value, median household income and the
 * share of households that own their home, from U.S. Census Bureau American Community Survey
 * 2019-2023 5-year estimates (tables B25077, B19013, B25003), built by
 * scripts/build-zip-market-data.mjs. No outside service is called.
 *
 * These are survey medians with sampling error, most of all in small ZIP codes. They describe
 * the area over 2019-2023, not today's sale prices. Every consumer must show MARKET_LABEL (or
 * MARKET_SOURCE) next to the numbers.
 *
 * Server-only (the data module is several hundred KB): never import this from a client component.
 */

export const MARKET_LABEL = "U.S. Census Bureau ACS 2019-2023 survey medians, not current sale prices.";
export const MARKET_SOURCE =
  "U.S. Census Bureau, American Community Survey 2019-2023 5-year estimates (tables B25077, B19013 and B25003)";

/** The Census top-codes these medians: a value at or above the cap means "this much or more". */
export const HOME_VALUE_TOP_CODE = 2_000_000;
export const INCOME_TOP_CODE = 250_000;

export interface ZipMarket {
  /** Median value of owner-occupied homes, in dollars. null when the Census published none. */
  medianHomeValue: number | null;
  /** True when medianHomeValue is the Census top code ($2,000,000+). */
  homeValueTopCoded: boolean;
  /** Median household income, in dollars. null when the Census published none. */
  medianHouseholdIncome: number | null;
  incomeTopCoded: boolean;
  /** Owner households as a whole percent of all households. null without household data. */
  ownerSharePct: number | null;
  /** Median home value ÷ median household income, one decimal. null when either is missing or top-coded. */
  priceToIncome: number | null;
  label: string;
  source: string;
}

export interface ZipMarketSourceRow {
  medianHomeValue: number | null;
  medianHouseholdIncome: number | null;
  ownerHouseholds: number | null;
  households: number | null;
  /** Median yearly property tax owner households paid (table B25103), in dollars. */
  medianRealEstateTax: number | null;
}

let cached: Map<string, ZipMarketSourceRow> | null = null;

const field = (raw: string | undefined): number | null => {
  if (raw === undefined || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Exported for tests: parses the generated "zip|value|income|owners|households|tax" rows. */
export function parseMarketRows(text: string): Map<string, ZipMarketSourceRow> {
  const rows = new Map<string, ZipMarketSourceRow>();
  for (const line of text.split("\n")) {
    const [zip, value, income, owners, households, tax] = line.split("|");
    if (!zip || !/^\d{5}$/.test(zip)) continue;
    rows.set(zip, {
      medianHomeValue: field(value),
      medianHouseholdIncome: field(income),
      ownerHouseholds: field(owners),
      households: field(households),
      medianRealEstateTax: field(tax),
    });
  }
  return rows;
}

function load(): Map<string, ZipMarketSourceRow> {
  if (!cached) cached = parseMarketRows(zlib.gunzipSync(Buffer.from(ZIP_MARKET_GZ_BASE64, "base64")).toString("utf8"));
  return cached;
}

/** Exported for tests: the snapshot for one source row, or null when it holds nothing worth showing. */
export function marketFromRow(row: ZipMarketSourceRow | undefined): ZipMarket | null {
  if (!row) return null;
  const value = row.medianHomeValue;
  const income = row.medianHouseholdIncome;
  const homeValueTopCoded = value !== null && value >= HOME_VALUE_TOP_CODE;
  const incomeTopCoded = income !== null && income >= INCOME_TOP_CODE;
  const ownerSharePct =
    row.households && row.households > 0 && row.ownerHouseholds !== null
      ? Math.round((Math.min(row.ownerHouseholds, row.households) / row.households) * 100)
      : null;
  if (value === null && income === null) return null;
  const priceToIncome =
    value !== null && income !== null && income > 0 && !homeValueTopCoded && !incomeTopCoded
      ? Math.round((value / income) * 10) / 10
      : null;
  return {
    medianHomeValue: value === null ? null : Math.min(value, HOME_VALUE_TOP_CODE),
    homeValueTopCoded,
    medianHouseholdIncome: income === null ? null : Math.min(income, INCOME_TOP_CODE),
    incomeTopCoded,
    ownerSharePct,
    priceToIncome,
    label: MARKET_LABEL,
    source: MARKET_SOURCE,
  };
}

/** Market snapshot for a 5-digit ZIP code, or null when the input is malformed or there is no Census estimate. */
export function zipMarket(zip: string): ZipMarket | null {
  if (!/^\d{5}$/.test(zip)) return null;
  return marketFromRow(load().get(zip));
}

/** The Census top-codes median property tax: at or above this means "this much or more". */
const TAX_TOP_CODE = 10_000;

export interface ZipPropertyTax {
  /** Percent of the home's value a year, two decimals. */
  pct: number;
  /** The Census reports the tax only as "$10,000 or more", so the real share is this or higher. */
  atLeast: boolean;
}

/**
 * What owner households in the ZIP code paid in property tax, as a percent of their home's value
 * (median tax ÷ median value). Null when either is missing, when the value is top-coded, or when the
 * result is outside anything a U.S. county charges. Long-time owners often pay less than a new buyer.
 */
export function taxFromRow(row: ZipMarketSourceRow | undefined): ZipPropertyTax | null {
  const { medianHomeValue: value, medianRealEstateTax: tax } = row ?? {};
  if (!value || !tax || value >= HOME_VALUE_TOP_CODE) return null;
  const pct = Math.round((Math.min(tax, TAX_TOP_CODE) / value) * 10_000) / 100;
  return pct >= 0.1 && pct <= 4 ? { pct, atLeast: tax >= TAX_TOP_CODE } : null;
}

export function zipPropertyTax(zip: string): ZipPropertyTax | null {
  return /^\d{5}$/.test(zip) ? taxFromRow(load().get(zip)) : null;
}
