import { monthlyPrincipalAndInterest } from "../home-calc";
import { zipToState } from "../compliance/zip-state";
import { countiesForZip } from "../loan-limits";
import type { PastClientRecord } from "../types";

/**
 * A rough value for a past client's home today: what it was worth at closing, moved by how much
 * prices in its county (or its state) have changed since. The price data is the Federal Housing
 * Finance Agency's House Price Index, public and free, read from FRED like the rate average.
 *
 * It is an area average, not an appraisal. It knows nothing about the house itself or about any
 * second loan, and it is shown to the loan officer only.
 */

/** One yearly or quarterly index, oldest first. */
export interface PriceIndex {
  id: string;
  /** "Tulare County" or "California". */
  area: string;
  kind: "county" | "state";
  points: Array<{ date: string; value: number }>;
}

export interface HomeValueEstimate {
  valueUsd: number;
  balanceUsd: number;
  equityPct: number;
  area: string;
  /** The year the price data runs to. */
  through: string;
}

const DAY = 86_400_000;
const KEEP_MS = DAY;
const RETRY_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;
/** Most price series read for one page. The areas with the most clients come first. */
export const MAX_SERIES = 24;
/** County data comes out once a year, so it can be over a year old and still be the newest there is. */
const MAX_AGE_DAYS = 850;
/** Loans on this list are assumed to run 30 years, which leaves the largest balance and the smallest equity. */
const TERM_YEARS = 30;

export interface SeriesRef {
  id: string;
  area: string;
  kind: PriceIndex["kind"];
}

/** The county's series, then the state's. A ZIP code in more than one county uses the one most people live in. */
export function seriesForZip(zip: string | undefined): SeriesRef[] {
  if (!zip || !/^\d{5}$/.test(zip)) return [];
  const refs: SeriesRef[] = [];
  const top = [...(countiesForZip(zip) ?? [])].sort((a, b) => b.percent - a.percent)[0];
  if (top && /^\d{5}$/.test(top.fips)) refs.push({ id: `ATNHPIUS${top.fips}A`, area: top.county?.name ?? "the county", kind: "county" });
  const state = zipToState(zip);
  if (state) refs.push({ id: `${state}STHPI`, area: `${state} statewide`, kind: "state" });
  return refs;
}

export function parsePriceIndex(csv: string): PriceIndex["points"] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (!/^(observation_date|DATE),/.test(header)) throw new Error("Unexpected price data.");
  return lines.flatMap((line) => {
    const [date, raw] = line.split(",");
    const value = raw?.trim() ? Number(raw) : Number.NaN;
    return /^\d{4}-\d\d-\d\d$/.test(date) && value > 0 ? [{ date, value }] : [];
  });
}

/** The newest index value dated on or before `date`: the period the loan closed in. */
function indexOn(points: PriceIndex["points"], date: string): number | null {
  let found: number | null = null;
  for (const point of points) {
    if (point.date > date) break;
    found = point.value;
  }
  return found;
}

export function remainingBalance(loanUsd: number, ratePct: number, months: number): number {
  const total = TERM_YEARS * 12;
  if (months <= 0) return loanUsd;
  if (months >= total) return 0;
  const r = ratePct / 1200;
  if (r === 0) return loanUsd * (1 - months / total);
  const payment = monthlyPrincipalAndInterest(loanUsd, ratePct, TERM_YEARS);
  const grown = Math.pow(1 + r, months);
  return Math.max(0, loanUsd * grown - (payment * (grown - 1)) / r);
}

/** Null unless the file has the home's value at closing, the loan, and the date, and there is price data for that date. */
export function estimateHomeValue(client: Pick<PastClientRecord, "homeValueUsd" | "loanAmountUsd" | "ratePct" | "closeDate">, index: PriceIndex | undefined, now: Date): HomeValueEstimate | null {
  const { homeValueUsd, loanAmountUsd, closeDate, ratePct } = client;
  const latest = index?.points.at(-1);
  if (!index || !latest || !homeValueUsd || !loanAmountUsd || !closeDate) return null;
  if (now.getTime() - Date.parse(latest.date) > MAX_AGE_DAYS * DAY) return null;
  const then = indexOn(index.points, closeDate);
  if (!then) return null;
  // A loan that closed after the newest data has no change to add.
  const valueUsd = homeValueUsd * (latest.value / then);
  const months = Math.floor((now.getTime() - Date.parse(closeDate)) / (30.4375 * DAY));
  // With no rate on file, nothing is taken off the loan: less equity shown, never more.
  const balanceUsd = ratePct === undefined ? loanAmountUsd : remainingBalance(loanAmountUsd, ratePct, months);
  return { valueUsd, balanceUsd, equityPct: 100 - (balanceUsd / valueUsd) * 100, area: index.area, through: latest.date.slice(0, 4) };
}

interface Cached {
  until: number;
  value: Promise<PriceIndex | null>;
}
const cache = new Map<string, Cached>();

async function readIndex(ref: SeriesRef): Promise<PriceIndex | null> {
  try {
    const response = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(ref.id)}`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const points = parsePriceIndex(await response.text());
    return points.length ? { ...ref, points } : null;
  } catch {
    return null;
  }
}

function priceIndex(ref: SeriesRef): Promise<PriceIndex | null> {
  const held = cache.get(ref.id);
  if (held && held.until > Date.now()) return held.value;
  const entry: Cached = { until: Date.now() + KEEP_MS, value: readIndex(ref) };
  cache.set(ref.id, entry);
  // A miss is asked for again sooner, and never held against the page.
  void entry.value.then((value) => {
    if (!value) entry.until = Date.now() + RETRY_MS;
  });
  return entry.value;
}

export type PriceIndexes = ReadonlyMap<string, PriceIndex>;

/** Price data for the clients that can use it, by ZIP code: the county's, or the state's when the county has none. */
export async function priceIndexesFor(clients: ReadonlyArray<Pick<PastClientRecord, "zipCode" | "homeValueUsd" | "loanAmountUsd" | "closeDate">>, read: (ref: SeriesRef) => Promise<PriceIndex | null> = priceIndex): Promise<PriceIndexes> {
  const wanted = new Map<string, { ref: SeriesRef; count: number }>();
  const zips = new Map<string, SeriesRef[]>();
  for (const client of clients) {
    if (!client.zipCode || !client.homeValueUsd || !client.loanAmountUsd || !client.closeDate) continue;
    const refs = zips.get(client.zipCode) ?? seriesForZip(client.zipCode);
    zips.set(client.zipCode, refs);
    for (const ref of refs) {
      const seen = wanted.get(ref.id);
      if (seen) seen.count += 1;
      else wanted.set(ref.id, { ref, count: 1 });
    }
  }
  const chosen = [...wanted.values()].sort((a, b) => b.count - a.count).slice(0, MAX_SERIES);
  const found = new Map((await Promise.all(chosen.map(({ ref }) => read(ref)))).flatMap((index) => (index ? [[index.id, index] as const] : [])));
  return new Map([...zips].flatMap(([zip, refs]) => {
    const index = refs.map((ref) => found.get(ref.id)).find(Boolean);
    return index ? [[zip, index] as const] : [];
  }));
}
