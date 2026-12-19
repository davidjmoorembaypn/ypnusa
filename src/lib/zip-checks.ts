import { writeDb } from "@/lib/db";
import type { DbShape, ZipCheckDayRecord } from "@/lib/types";

/**
 * A daily count of ZIP code availability checks, for the owner's /admin/leads page. A count is
 * all it is: no visitor, address, time of day or page is kept, so it says nothing about a person.
 *
 * Checks are added up in memory and saved together, because saving rewrites the whole data file.
 * A restart can lose the last half minute of counts.
 */
const FLUSH_MS = 30_000;
export const ZIP_CHECK_DAYS_KEPT = 90;
const MAX_ROWS = 10_000;
const MAX_WAITING = 2_000;

const waiting = new Map<string, ZipCheckDayRecord>();
let timer: ReturnType<typeof setTimeout> | null = null;

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });

/** YYYY-MM-DD in California, where the owner is. */
export function californiaDay(at: number | Date = Date.now()): string {
  return DAY.format(at);
}

/** Never throws and never waits: a visitor's check must not depend on it. */
export function countZipCheck(zip: string, available: boolean, now: number = Date.now()): void {
  const day = californiaDay(now);
  const key = `${day}|${zip}`;
  let row = waiting.get(key);
  if (!row) {
    if (waiting.size >= MAX_WAITING) return;
    row = { day, zip, open: 0, claimed: 0 };
    waiting.set(key, row);
  }
  if (available) row.open += 1;
  else row.claimed += 1;
  if (!timer) {
    timer = setTimeout(flushZipChecks, FLUSH_MS);
    timer.unref?.();
  }
}

export function flushZipChecks(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!waiting.size) return;
  const rows = [...waiting.values()];
  waiting.clear();
  try {
    writeDb((db) => mergeZipChecks(db, rows));
  } catch (error) {
    console.error("[zip-checks] counts not saved:", error instanceof Error ? error.message : error);
  }
}

export function mergeZipChecks(db: Pick<DbShape, "zipCheckDays">, rows: ZipCheckDayRecord[], now: number = Date.now()): void {
  const byKey = new Map(db.zipCheckDays.map((row) => [`${row.day}|${row.zip}`, row]));
  for (const row of rows) {
    const saved = byKey.get(`${row.day}|${row.zip}`);
    if (saved) {
      saved.open += row.open;
      saved.claimed += row.claimed;
    } else db.zipCheckDays.push({ ...row });
  }
  const oldest = californiaDay(now - ZIP_CHECK_DAYS_KEPT * 86_400_000);
  db.zipCheckDays = db.zipCheckDays.filter((row) => row.day >= oldest).slice(-MAX_ROWS);
}
