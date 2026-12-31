/**
 * Public data a page shows without ever waiting for it.
 *
 * A page reads the copy in memory and any download runs beside it: through node:https, which Next.js
 * does not track, with a plain timer that closes the connection. Why not `fetch`: on Dec 27, 2026 a
 * `fetch` with `AbortSignal.timeout` never ended on the live server's Node version, and Next.js made
 * every visitor wait for it (the full story is in central-valley-monitor-source.ts).
 */
import { get } from "node:https";
import type { IncomingMessage } from "node:http";

const DOWNLOAD_LIMIT_MS = 10_000;
const MAX_BYTES = 1_000_000;

export type Get = (url: string, onResponse: (res: IncomingMessage) => void) => ReturnType<typeof get>;

/** Always settles within `limitMs`, even if the other side stops answering halfway. */
export function downloadText(url: string, limitMs = DOWNLOAD_LIMIT_MS, httpGet: Get = get): Promise<string> {
  return new Promise((resolve, reject) => {
    const finish = (error: Error | null, text = "") => {
      clearTimeout(timer);
      if (error) {
        reject(error);
        req.destroy();
        return;
      }
      resolve(text);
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
 * that never ends cannot stop later ones. `update` returns the copy to keep from now on.
 */
export function createBackgroundCopy<T>(options: {
  name: string;
  initial: T;
  update: (current: T) => Promise<T>;
  checkEveryMs: number;
  retryAfterMs: number;
  now?: () => number;
}): () => T {
  const { name, initial, update, checkEveryMs, retryAfterMs, now = Date.now } = options;
  let current = initial;
  let nextCheck = 0;
  return () => {
    if (now() >= nextCheck) {
      nextCheck = now() + retryAfterMs;
      update(current).then(
        (updated) => {
          current = updated;
          nextCheck = now() + checkEveryMs;
        },
        (error: unknown) => console.warn(`${name}: keeping the current copy,`, error instanceof Error ? error.message : error),
      );
    }
    return current;
  };
}
