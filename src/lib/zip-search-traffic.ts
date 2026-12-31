import snapshot from "@/content/zip-search-traffic.json";
import { zipPlace } from "@/lib/geo/zip-geo";
import { isZipIndexable } from "@/lib/zip-index";

/**
 * How often Google showed each ypnus.com/zip/<ZIP code> page in search, and how many people clicked.
 *
 * Real Search Console numbers only, always with the dates they cover. Nothing here estimates,
 * rounds up or fills a gap: a page Google never showed says so. The numbers come from
 * src/content/zip-search-traffic.json, written by scripts/build-zip-search-traffic.mjs from a
 * Search Console export of the pages report.
 *
 * Owner's choice (Dec 31 2026): the public checker shows market demand and these numbers stay off
 * it. The owner sees them at /admin/zip-traffic. ZIP_SEARCH_TRAFFIC_PUBLIC=true puts them on the
 * checker too; an export older than MAX_PUBLIC_AGE_DAYS is never shown there.
 */

export const MAX_PUBLIC_AGE_DAYS = 45;
const DAY_MS = 86_400_000;

export interface ZipTrafficRow {
  zip: string;
  impressions: number;
  clicks: number;
}

export interface ZipTrafficSnapshot {
  startDate: string;
  endDate: string;
  fetchedOn: string;
  rows: ZipTrafficRow[];
}

export interface ZipSearchTraffic {
  zip: string;
  /**
   * shown: Google showed the page at least once in the window.
   * not_shown: the page is open to Google but was not shown in the window.
   * not_open: the page isn't offered to Google yet (src/lib/zip-index.ts), so it can't have numbers.
   */
  state: "shown" | "not_shown" | "not_open";
  impressions: number;
  clicks: number;
  startDate: string;
  endDate: string;
}

export function zipTrafficSnapshot(): ZipTrafficSnapshot {
  return snapshot;
}

export function searchTrafficForZip(zip: string, data: ZipTrafficSnapshot = snapshot, indexable: (zip: string) => boolean = isZipIndexable): ZipSearchTraffic | null {
  if (!/^\d{5}$/.test(zip) || !zipPlace(zip)) return null;
  const row = data.rows.find((item) => item.zip === zip);
  const state = row && row.impressions > 0 ? "shown" : indexable(zip) ? "not_shown" : "not_open";
  return { zip, state, impressions: row?.impressions ?? 0, clicks: row?.clicks ?? 0, startDate: data.startDate, endDate: data.endDate };
}

export function searchTrafficIsPublic(env: Record<string, string | undefined> = process.env): boolean {
  return env.ZIP_SEARCH_TRAFFIC_PUBLIC?.trim().toLowerCase() === "true";
}

/** For the public checker: null while the switch is off or the export is too old to call current. */
export function publicSearchTrafficForZip(zip: string, options: { env?: Record<string, string | undefined>; now?: Date; data?: ZipTrafficSnapshot } = {}): ZipSearchTraffic | null {
  if (!searchTrafficIsPublic(options.env)) return null;
  const data = options.data ?? snapshot;
  const age = (options.now ?? new Date()).getTime() - Date.parse(`${data.endDate}T00:00:00Z`);
  if (!(age <= MAX_PUBLIC_AGE_DAYS * DAY_MS)) return null;
  return searchTrafficForZip(zip, data);
}
