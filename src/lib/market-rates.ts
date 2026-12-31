import bundled from "@/content/market-rates.json";
import { createBackgroundCopy, downloadText } from "@/lib/background-copy";

/**
 * Freddie Mac's weekly national averages for 30-year and 15-year fixed-rate mortgages (the Primary
 * Mortgage Market Survey). Freddie Mac's page says the information "may be used with proper
 * attribution" (https://www.freddiemac.com/pmms, read Dec 31 2026), so every place that shows a number
 * names Freddie Mac and the week, and never changes the number.
 *
 * What it is: an average interest rate on conforming purchase loans. It is not an APR, it is not an
 * offer, and no loan officer or lender on this site is offering it. Cerebro never repeats it.
 *
 * Server-only. Pages read the copy in memory; the download runs in the background, so no page waits
 * for it. The bundled copy covers a restart. If nothing newer arrives, currentMarketRates() returns
 * null once the last week is too old, and the pages show nothing instead of an old average.
 */

export interface MarketRates {
  /** The survey date Freddie Mac prints, "YYYY-MM-DD" (a Thursday, or the day before a holiday). */
  date: string;
  rate30: number;
  rate15: number;
}

export const PMMS_URL = "https://www.freddiemac.com/pmms";
const FREDDIE_CSV = "https://www.freddiemac.com/pmms/docs/PMMS_history.csv";
/** The same survey, republished by the St. Louis Fed with Freddie Mac's permission. */
const FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=MORTGAGE30US,MORTGAGE15US";

const DAY = 86_400_000;
/** New averages come out every week. After this many days the last one no longer shows. */
export const RATES_MAX_AGE_DAYS = 16;

const sane = (n: number) => Number.isFinite(n) && n >= 1 && n <= 20;

function isoDate(raw: string): string | null {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const iso = us ? `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}` : raw;
  return /^\d{4}-\d\d-\d\d$/.test(iso) && Number.isFinite(Date.parse(iso)) ? iso : null;
}

/** The newest week with both averages in Freddie Mac's file or FRED's, or null when the file is not what we expect. */
export function parseRatesCsv(text: string): MarketRates | null {
  const [header = "", ...lines] = text.trim().split(/\r?\n/);
  const columns = header.split(",").map((c) => c.trim().toLowerCase());
  const at = (...names: string[]) => columns.findIndex((c) => names.includes(c));
  const [day, r30, r15] = [at("date", "observation_date"), at("pmms30", "mortgage30us"), at("pmms15", "mortgage15us")];
  if (day < 0 || r30 < 0 || r15 < 0) return null;
  let newest: MarketRates | null = null;
  for (const line of lines) {
    const cells = line.split(",").map((c) => c.trim());
    const date = isoDate(cells[day] ?? "");
    const [rate30, rate15] = [cells[r30], cells[r15]].map((c) => (c ? Number(c) : NaN));
    if (date && sane(rate30) && sane(rate15) && (!newest || date > newest.date)) newest = { date, rate30, rate15 };
  }
  return newest;
}

/** Null when the week is in the future or too old to call current. */
export function ifCurrent(rates: MarketRates, now: Date = new Date()): MarketRates | null {
  const age = now.getTime() - Date.parse(rates.date);
  return age > -DAY && age <= RATES_MAX_AGE_DAYS * DAY ? rates : null;
}

export async function newestRates(current: MarketRates, download: (url: string) => Promise<string>, now: Date = new Date()): Promise<MarketRates> {
  let reason: unknown;
  for (const url of [FREDDIE_CSV, FRED_CSV]) {
    try {
      const found = parseRatesCsv(await download(url));
      if (found && Date.parse(found.date) - now.getTime() < DAY) return found.date > current.date ? found : current;
      reason = new Error("the file has no usable week");
    } catch (error) {
      reason = error;
    }
  }
  throw reason;
}

const shared = globalThis as typeof globalThis & { __marketRates?: () => MarketRates };

export function currentMarketRates(now: Date = new Date()): MarketRates | null {
  // A release is built from the bundled copy, so a build never depends on the network.
  if (process.env.NEXT_PHASE === "phase-production-build") return ifCurrent(bundled, now);
  shared.__marketRates ??= createBackgroundCopy<MarketRates>({
    name: "Freddie Mac averages",
    initial: bundled,
    update: (current) => newestRates(current, (url) => downloadText(url)),
    checkEveryMs: 6 * 3_600_000,
    retryAfterMs: 900_000,
  });
  return ifCurrent(shared.__marketRates(), now);
}
