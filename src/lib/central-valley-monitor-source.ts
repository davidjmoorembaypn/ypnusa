/**
 * Where the Central Valley pages get their numbers while the server is running.
 *
 * No page ever waits for the download. On Dec 27, 2026 the housing monitor page stopped opening for
 * every visitor. Next.js rebuilds a page once and makes all visitors wait for that one rebuild, so
 * a rebuild that never ends takes the page down until the app restarts. The page used to download
 * this file with `fetch` and `AbortSignal.timeout(5_000)`. On Node 20.18, which the live server
 * runs, that can wait forever: when the limit passes just as a gzip answer finishes arriving, the
 * body never ends and never fails (8% of badly timed downloads in a test; none on Node 22).
 *
 * So pages read the copy in memory, and the download runs beside them: through node:https, which
 * Next.js does not track, with a plain timer that closes the connection (src/lib/background-copy.ts).
 */
import { createBackgroundCopy, downloadText, type Get } from "@/lib/background-copy";
import { BUNDLED_MONITOR, MONITOR_REMOTE_URL, newestMonitor, type MonitorData } from "@/lib/central-valley-monitor";

const HOUR = 3_600_000;
export const CHECK_EVERY_MS = 6 * HOUR;
export const RETRY_AFTER_MS = HOUR / 4;

export async function downloadJson(url: string, limitMs?: number, httpGet?: Get): Promise<unknown> {
  return JSON.parse(await downloadText(url, limitMs, httpGet));
}

export function createMonitorSource(download: () => Promise<unknown>, now?: () => number): () => MonitorData {
  return createBackgroundCopy({
    name: "Central Valley monitor",
    initial: BUNDLED_MONITOR,
    update: async (current) => newestMonitor(await download(), current),
    checkEveryMs: CHECK_EVERY_MS,
    retryAfterMs: RETRY_AFTER_MS,
    now,
  });
}

/** One copy per server process: Next.js loads this module separately for each route that uses it. */
const shared = globalThis as typeof globalThis & { __centralValleyMonitor?: () => MonitorData };

export function currentMonitor(): MonitorData {
  // A release is built from the bundled copy, so a build never depends on the network.
  if (process.env.NEXT_PHASE === "phase-production-build") return BUNDLED_MONITOR;
  shared.__centralValleyMonitor ??= createMonitorSource(() => downloadJson(MONITOR_REMOTE_URL));
  return shared.__centralValleyMonitor();
}
