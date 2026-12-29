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
 * Next.js does not track, with a plain timer that closes the connection.
 */
import { get } from "node:https";
import type { IncomingMessage } from "node:http";
import { BUNDLED_MONITOR, MONITOR_REMOTE_URL, newestMonitor, type MonitorData } from "@/lib/central-valley-monitor";

const HOUR = 3_600_000;
export const CHECK_EVERY_MS = 6 * HOUR;
export const RETRY_AFTER_MS = HOUR / 4;
const DOWNLOAD_LIMIT_MS = 10_000;
const MAX_BYTES = 1_000_000;

type Get = (url: string, onResponse: (res: IncomingMessage) => void) => ReturnType<typeof get>;

/** Always settles within `limitMs`, even if the other side stops answering halfway. */
export function downloadJson(url: string, limitMs = DOWNLOAD_LIMIT_MS, httpGet: Get = get): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const finish = (error: Error | null, text = "") => {
      clearTimeout(timer);
      if (error) {
        reject(error);
        req.destroy();
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch (cause) {
        reject(cause);
      }
    };
    const timer = setTimeout(() => finish(new Error(`no complete answer within ${limitMs} ms`)), limitMs);
    timer.unref();
    const req = httpGet(url, (res) => {
      if (res.statusCode !== 200) return finish(new Error(`answered ${res.statusCode}`));
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (part: Buffer) => {
        size += part.length;
        if (size > MAX_BYTES) return finish(new Error("answer is too large"));
        parts.push(part);
      });
      res.on("end", () => finish(null, Buffer.concat(parts).toString("utf8")));
      res.on("error", (error) => finish(error));
    });
    req.on("error", (error) => finish(error));
  });
}

/**
 * Returns a function that answers at once with the newest copy in memory and, when a check is due,
 * starts one in the background. The next check is booked before the download starts, so a download
 * that never ends cannot stop later ones.
 */
export function createMonitorSource(download: () => Promise<unknown>, now: () => number = Date.now): () => MonitorData {
  let current = BUNDLED_MONITOR;
  let nextCheck = 0;
  return () => {
    if (now() >= nextCheck) {
      nextCheck = now() + RETRY_AFTER_MS;
      download().then(
        (downloaded) => {
          current = newestMonitor(downloaded, current);
          nextCheck = now() + CHECK_EVERY_MS;
        },
        (error: unknown) => console.warn("Central Valley monitor: keeping the current copy,", error instanceof Error ? error.message : error),
      );
    }
    return current;
  };
}

/** One copy per server process: Next.js loads this module separately for each route that uses it. */
const shared = globalThis as typeof globalThis & { __centralValleyMonitor?: () => MonitorData };

export function currentMonitor(): MonitorData {
  // A release is built from the bundled copy, so a build never depends on the network.
  if (process.env.NEXT_PHASE === "phase-production-build") return BUNDLED_MONITOR;
  shared.__centralValleyMonitor ??= createMonitorSource(() => downloadJson(MONITOR_REMOTE_URL));
  return shared.__centralValleyMonitor();
}
