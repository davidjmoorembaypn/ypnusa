import { downloadText } from "@/lib/background-copy";
import { zipToState } from "@/lib/compliance/zip-state";
import { countiesForZip, LOAN_LIMIT_STATES } from "@/lib/loan-limits";

/**
 * How home prices have moved around a ZIP code: the Federal Housing Finance Agency's quarterly House
 * Price Index, a free public federal figure, read from FRED like the rate average. It covers a metro
 * area or a whole state, never one street or one house, so every place that shows it names the area
 * and calls any dollar figure made from it an estimate.
 */

export interface PriceSeries {
  id: string;
  area: { en: string; es: string };
}

/** One quarter. `date` is its first day. */
export interface PricePoint {
  date: string;
  value: number;
}

/** California counties that are a metro area of their own, by county code. Everywhere else uses the state. */
const COUNTY_METRO: Readonly<Record<string, [cbsa: string, name: string]>> = {
  "06107": ["47300", "Visalia"],
  "06019": ["23420", "Fresno"],
  "06031": ["25260", "Hanford"],
  "06039": ["31460", "Madera"],
  "06029": ["12540", "Bakersfield"],
  "06047": ["32900", "Merced"],
  "06099": ["33700", "Modesto"],
  "06077": ["44700", "Stockton"],
};

/** The metro's series first, then the state's. A ZIP code in two counties uses the one most people live in. */
export function priceSeriesForZip(zip: string): PriceSeries[] {
  const found: PriceSeries[] = [];
  const top = [...(countiesForZip(zip) ?? [])].sort((a, b) => b.percent - a.percent)[0];
  const metro = top ? COUNTY_METRO[top.fips] : undefined;
  if (metro) found.push({ id: `ATNHPIUS${metro[0]}Q`, area: { en: `the ${metro[1]} area`, es: `la zona de ${metro[1]}` } });
  const state = zipToState(zip);
  const name = LOAN_LIMIT_STATES.find((item) => item.code === state)?.name;
  if (state && name) found.push({ id: `${state}STHPI`, area: { en: name, es: name } });
  return found;
}

export function parsePriceSeries(csv: string): PricePoint[] {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (!/^(observation_date|DATE),/.test(header)) throw new Error("Unexpected price data.");
  return lines.flatMap((line) => {
    const [date, raw] = line.split(",");
    const value = raw?.trim() ? Number(raw) : Number.NaN;
    return /^\d{4}-\d\d-\d\d$/.test(date) && value > 0 ? [{ date, value }] : [];
  });
}

/** A quarter comes out about two months after it ends. Past this many days the newest one no longer shows. */
const MAX_AGE_DAYS = 300;
const KEEP_MS = 86_400_000;
const cache = new Map<string, { until: number; points: PricePoint[] }>();

export interface AreaPrices {
  series: PriceSeries;
  latest: PricePoint;
  /** The same quarter a year earlier, when there is one. */
  yearAgo?: PricePoint;
}

export type ReadSeries = (id: string) => Promise<string>;
const fromFred: ReadSeries = (id) => downloadText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`);

/** The newest price figures near a ZIP code, or null when there are none recent enough to use. */
export async function areaPrices(zip: string, now: Date = new Date(), read: ReadSeries = fromFred): Promise<AreaPrices | null> {
  for (const series of priceSeriesForZip(zip)) {
    try {
      let points = read === fromFred ? cache.get(series.id) : undefined;
      if (!points || points.until < now.getTime()) {
        points = { until: now.getTime() + KEEP_MS, points: parsePriceSeries(await read(series.id)).slice(-12) };
        if (read === fromFred) cache.set(series.id, points);
      }
      const latest = points.points.at(-1);
      if (!latest || now.getTime() - Date.parse(latest.date) > MAX_AGE_DAYS * 86_400_000) continue;
      const lastYear = `${Number(latest.date.slice(0, 4)) - 1}${latest.date.slice(4)}`;
      const yearAgo = points.points.find((point) => point.date === lastYear);
      return { series, latest, ...(yearAgo ? { yearAgo } : {}) };
    } catch {
      // The state's series is tried next; with neither, the email leaves prices out.
    }
  }
  return null;
}
