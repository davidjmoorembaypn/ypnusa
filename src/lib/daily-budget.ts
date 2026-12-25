import fs from "node:fs";
import { dataFilePath, ensureDataDirExists } from "@/lib/db";

/**
 * A count per UTC day that survives restarts and deploys, for spending caps such as the shared
 * daily limit on anonymous Cerebro chats. The in-memory rate limiter (src/lib/rate-limit.ts)
 * starts at zero on every restart, so a cost cap kept only there could be spent again after
 * each deploy. One small JSON file per budget sits in the data folder; writing it is best effort
 * (if the disk write fails the count still holds in memory until the next restart).
 */
interface BudgetState {
  day: string;
  count: number;
}

const states = new Map<string, BudgetState>();

function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function fileFor(name: string): string {
  return dataFilePath(`daily-budget-${name}.json`);
}

function load(name: string): BudgetState {
  try {
    const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ fileFor(name), "utf8")) as Partial<BudgetState>;
    if (typeof parsed.day === "string" && typeof parsed.count === "number" && Number.isFinite(parsed.count) && parsed.count >= 0) {
      return { day: parsed.day, count: Math.floor(parsed.count) };
    }
  } catch {
    // No file yet, or unreadable: start from zero.
  }
  return { day: "", count: 0 };
}

function save(name: string, state: BudgetState): void {
  try {
    ensureDataDirExists();
    const target = fileFor(name);
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(/*turbopackIgnore: true*/ tmp, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(/*turbopackIgnore: true*/ tmp, target);
  } catch {
    // Best effort: the in-memory count still applies.
  }
}

/** Seconds until the next UTC midnight, when every daily budget starts again. */
function secondsToNextUtcDay(now: number): number {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return Math.max(1, Math.ceil((next.getTime() - now) / 1000));
}

/**
 * Takes one unit from today's budget `name`. Refused (ok: false) once `cap` units were taken
 * today (UTC), with the seconds until the budget resets.
 */
export function takeDailyBudget(name: string, cap: number, now: number = Date.now()): { ok: boolean; retryAfter: number } {
  const day = utcDay(now);
  let state = states.get(name) ?? load(name);
  if (state.day !== day) state = { day, count: 0 };
  if (state.count >= cap) {
    states.set(name, state);
    return { ok: false, retryAfter: secondsToNextUtcDay(now) };
  }
  state = { day, count: state.count + 1 };
  states.set(name, state);
  save(name, state);
  return { ok: true, retryAfter: 0 };
}

/** Tests only: forget the in-memory counts so the next call reads the file again. */
export function resetDailyBudgetsForTests(): void {
  states.clear();
}
