import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Crash-safe JSON and JSONL files for Cerebro's governance data (pending approvals, audit log).
 *
 * Two protections:
 * 1. A per-file promise queue: every read-modify-write and append for one path runs one at a time
 *    inside this process, so two concurrent requests never interleave.
 * 2. Atomic replace: a write goes to `<file>.tmp.<pid>.<uuid>` and is renamed over the target, so a
 *    crash mid-write leaves either the old file or the new one, never half of each.
 *
 * The queue is in memory, so it covers one Node process. Only the web app writes these files; if a
 * second process ever needs to, it must go through the app's API or these files need a lock file.
 * The main store (src/lib/db.ts) keeps its own cross-process lock and is not touched here.
 */

const queues = new Map<string, Promise<unknown>>();

function keyFor(file: string): string {
  return path.resolve(file);
}

/** Run `task` after every earlier task for the same file has settled. */
export function withFileLock<T>(file: string, task: () => Promise<T>): Promise<T> {
  const key = keyFor(file);
  const previous = queues.get(key) ?? Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  queues.set(key, tail);
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key);
  });
  return run;
}

async function readRaw(file: string): Promise<string | null> {
  try {
    return await fs.readFile(/*turbopackIgnore: true*/ file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeRawAtomic(file: string, text: string): Promise<void> {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}.${randomUUID()}`;
  try {
    await fs.writeFile(/*turbopackIgnore: true*/ tmp, text, "utf8");
    await fs.rename(/*turbopackIgnore: true*/ tmp, file);
  } catch (error) {
    await fs.rm(/*turbopackIgnore: true*/ tmp, { force: true }).catch(() => undefined);
    throw error;
  }
}

function parseOr<T>(text: string | null, fallback: T): T {
  if (text === null || !text.trim()) return fallback;
  return JSON.parse(text) as T;
}

/** Read a JSON file. A missing or empty file gives `fallback`; invalid JSON throws. */
export function readJson<T>(file: string, fallback: T): Promise<T> {
  return withFileLock(file, async () => parseOr(await readRaw(file), fallback));
}

export function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  return withFileLock(file, () => writeRawAtomic(file, `${JSON.stringify(value, null, 2)}\n`));
}

/** Read, change and write back one JSON file as a single step. Returns what `mutate` returns. */
export function updateJson<T, R>(file: string, fallback: T, mutate: (current: T) => { next: T; result: R }): Promise<R> {
  return withFileLock(file, async () => {
    const current = parseOr(await readRaw(file), fallback);
    const { next, result } = mutate(current);
    await writeRawAtomic(file, `${JSON.stringify(next, null, 2)}\n`);
    return result;
  });
}

/** True when the file has content that does not end in a line break (only its last byte is read). */
async function endsMidLine(file: string): Promise<boolean> {
  let handle: fs.FileHandle | undefined;
  try {
    handle = await fs.open(/*turbopackIgnore: true*/ file, "r");
    const { size } = await handle.stat();
    if (size === 0) return false;
    const last = Buffer.alloc(1);
    await handle.read(last, 0, 1, size - 1);
    return last[0] !== 0x0a;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  } finally {
    await handle?.close();
  }
}

/** Append one record as one line. The line is written whole, in order with other appends. */
export function appendJsonl(file: string, record: unknown): Promise<void> {
  return withFileLock(file, async () => {
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
    // A crash can leave a half-written last line with no line break. Start on a fresh line so
    // this record is not glued onto that fragment and lost with it.
    const prefix = (await endsMidLine(file)) ? "\n" : "";
    await fs.appendFile(/*turbopackIgnore: true*/ file, `${prefix}${JSON.stringify(record)}\n`, "utf8");
  });
}

function parseLines<T>(text: string | null): T[] {
  if (!text) return [];
  const records: T[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      records.push(JSON.parse(line) as T);
    } catch {
      // A torn last line after a crash is skipped, not fatal.
    }
  }
  return records;
}

export function readJsonl<T>(file: string): Promise<T[]> {
  return withFileLock(file, async () => parseLines<T>(await readRaw(file)));
}

/** Rewrite a JSONL file through `mutate`, atomically. Returns what `mutate` returns as `result`. */
export function updateJsonl<T, R>(file: string, mutate: (records: T[]) => { next: T[]; result: R }): Promise<R> {
  return withFileLock(file, async () => {
    const { next, result } = mutate(parseLines<T>(await readRaw(file)));
    await writeRawAtomic(file, next.map((record) => JSON.stringify(record)).join("\n") + (next.length ? "\n" : ""));
    return result;
  });
}
