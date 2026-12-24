import { readDb, writeDb } from "@/lib/db";
import { isoWeek } from "@/lib/iso-week";
import { localDay } from "@/lib/officer-local-time";
import type { DbShape, OfficerProgressRecord } from "@/lib/types";

/**
 * The game part of the loan officer dashboard: points, levels, a weekly goal, a weekly streak and
 * badges, earned by finishing the moves in src/lib/moves.ts.
 *
 * Rules that keep it fair and compliant:
 * - Points pay for doing the work, never for how it turns out for a borrower. Approving, editing
 *   and skipping one of Cerebro's drafts all pay the same, so there is no reason to approve a
 *   message without reading it, and no reward for a loan stage, an approval or a closing.
 * - Everything is counted from what happened in the app, and each thing pays once.
 * - Points, levels and badges have no cash value and are private to the officer.
 * - The goal is weekly, and clearing every move Cerebro has counts too, so a quiet week or a
 *   weekend never breaks a streak.
 */

export const WEEKLY_GOAL = 5;

export interface LevelDef {
  name: string;
  /** Points where the level starts. */
  from: number;
}

export const LEVELS: readonly LevelDef[] = [
  { name: "Rookie", from: 0 },
  { name: "Go-Getter", from: 100 },
  { name: "Local Pro", from: 250 },
  { name: "Closer", from: 500 },
  { name: "Rainmaker", from: 1000 },
  { name: "Legend", from: 2000 },
];

export interface BadgeDef {
  id: string;
  name: string;
  /** How to earn it, in plain words. */
  how: string;
}

export const BADGES: readonly BadgeDef[] = [
  { id: "first-move", name: "First move", how: "Finish your first move" },
  { id: "zip-locked", name: "Home turf", how: "Lock your ZIP code" },
  { id: "calendar", name: "Open calendar", how: "Connect Google Calendar" },
  { id: "on-the-map", name: "On the map", how: "Get listed on Google" },
  { id: "everywhere", name: "Everywhere", how: "Finish all your free listings" },
  { id: "clean-desk", name: "Clean desk", how: "Clear every move in one week" },
  { id: "streak-4", name: "On a roll", how: "Hit your weekly goal 4 weeks in a row" },
  { id: "streak-12", name: "Unstoppable", how: "Hit your weekly goal 12 weeks in a row" },
];

const BADGE_IDS = new Set(BADGES.map((badge) => badge.id));
/** One-time setup steps that also earn a badge. */
const MILESTONE_BADGE: Record<string, string> = {
  "setup:zip": "zip-locked",
  "setup:calendar": "calendar",
  "listing:google": "on-the-map",
};

const MAX_PAID_KEYS = 600;

export function weekOf(now: Date, timeZone: string): string {
  // Noon on the officer's own calendar day, so the week turns over on their Monday.
  return isoWeek(new Date(`${localDay(now, timeZone)}T12:00:00`));
}

/** The ISO week right before this one, for the officer. */
export function weekBefore(now: Date, timeZone: string): string {
  return weekOf(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), timeZone);
}

export interface PaidMove {
  key: string;
  points: number;
  /** When it happened. Something from an earlier week pays points but doesn't count for this week. */
  at?: string;
  /** A one-time setup step: remembered for good. */
  milestone?: boolean;
}

export interface PayResult {
  gained: number;
  levelUp?: string;
  newBadges: string[];
  goalMet: boolean;
  progress: ProgressView;
}

export interface ProgressView {
  points: number;
  moves: number;
  level: string;
  levelNumber: number;
  nextLevel: string | null;
  toNext: number;
  /** 0 to 100, how far through the current level. */
  levelPercent: number;
  weekMoves: number;
  weekGoal: number;
  weekDone: boolean;
  /** Weeks in a row, counting this one once its goal is met. */
  streak: number;
  bestStreak: number;
  badges: Array<BadgeDef & { earned: boolean }>;
}

function emptyRecord(userId: string, now: Date, week: string): OfficerProgressRecord {
  const stamp = now.toISOString();
  return { userId, createdAt: stamp, updatedAt: stamp, points: 0, moves: 0, week, weekMoves: 0, streak: 0, bestStreak: 0, paid: [], milestones: [], badges: [], snoozed: {} };
}

export function levelIndex(points: number): number {
  let index = 0;
  LEVELS.forEach((level, at) => {
    if (points >= level.from) index = at;
  });
  return index;
}

/** The record as it reads today: last week's count and a broken streak don't carry over. */
export function progressView(record: OfficerProgressRecord | undefined, now: Date, timeZone: string): ProgressView {
  const week = weekOf(now, timeZone);
  const points = record?.points ?? 0;
  const at = levelIndex(points);
  const next = LEVELS[at + 1];
  const weekDone = record?.goalWeek === week;
  const alive = weekDone || (record?.goalWeek !== undefined && record.goalWeek === weekBefore(now, timeZone));
  const earned = new Set((record?.badges ?? []).map((badge) => badge.id));
  return {
    points,
    moves: record?.moves ?? 0,
    level: LEVELS[at].name,
    levelNumber: at + 1,
    nextLevel: next?.name ?? null,
    toNext: next ? next.from - points : 0,
    levelPercent: next ? Math.min(100, Math.round(((points - LEVELS[at].from) / (next.from - LEVELS[at].from)) * 100)) : 100,
    weekMoves: record?.week === week ? record.weekMoves : 0,
    weekGoal: WEEKLY_GOAL,
    weekDone,
    streak: alive ? (record?.streak ?? 0) : 0,
    bestStreak: record?.bestStreak ?? 0,
    badges: BADGES.map((badge) => ({ ...badge, earned: earned.has(badge.id) })),
  };
}

export function progressRecordFor(userId: string, db: Pick<DbShape, "officerProgress"> = readDb()): OfficerProgressRecord | undefined {
  return db.officerProgress.find((record) => record.userId === userId);
}

/** True once a move has paid, so it is never offered or paid again. */
export function isPaidMove(record: OfficerProgressRecord | undefined, key: string): boolean {
  return Boolean(record && (record.paid.includes(key) || record.milestones.includes(key)));
}

export function isSnoozed(record: OfficerProgressRecord | undefined, key: string, now: Date): boolean {
  const until = record?.snoozed[key];
  return Boolean(until) && Date.parse(until as string) > now.getTime();
}

/**
 * Pays for finished moves. Each key pays once, whoever asks and however often. `cleared` means
 * nothing is left to do right now, which meets the weekly goal by itself once at least one move
 * was made this week.
 */
export function payMoves(
  userId: string,
  items: readonly PaidMove[],
  options: { now?: Date; timeZone: string; cleared?: boolean; allListingsDone?: boolean },
): PayResult {
  const now = options.now ?? new Date();
  const { timeZone } = options;
  const week = weekOf(now, timeZone);
  const existing = progressRecordFor(userId);
  const fresh = items.filter((item, index) => !isPaidMove(existing, item.key) && items.findIndex((other) => other.key === item.key) === index);
  const goalPending = Boolean(options.cleared && existing && existing.goalWeek !== week && existing.week === week && existing.weekMoves > 0);
  const listingsPending = Boolean(options.allListingsDone && !existing?.badges.some((badge) => badge.id === "everywhere"));
  if (fresh.length === 0 && !goalPending && !listingsPending) {
    return { gained: 0, newBadges: [], goalMet: false, progress: progressView(existing, now, timeZone) };
  }

  const outcome: PayResult = { gained: 0, newBadges: [], goalMet: false, progress: progressView(existing, now, timeZone) };
  writeDb((db) => {
    let record = db.officerProgress.find((item) => item.userId === userId);
    if (!record) {
      record = emptyRecord(userId, now, week);
      db.officerProgress.push(record);
    }
    if (record.week !== week) {
      record.week = week;
      record.weekMoves = 0;
    }
    const before = levelIndex(record.points);
    const award = (id: string) => {
      if (!BADGE_IDS.has(id) || record.badges.some((badge) => badge.id === id)) return;
      record.badges.push({ id, at: now.toISOString() });
      outcome.newBadges.push(BADGES.find((badge) => badge.id === id)!.name);
    };
    for (const item of fresh) {
      // Checked again inside the write: two tabs can finish the same move at once.
      if (isPaidMove(record, item.key)) continue;
      (item.milestone ? record.milestones : record.paid).push(item.key);
      record.points += item.points;
      record.moves += 1;
      outcome.gained += item.points;
      const at = item.at ? new Date(item.at) : now;
      if (Number.isNaN(at.getTime()) || weekOf(at, timeZone) === week) record.weekMoves += 1;
      delete record.snoozed[item.key];
      if (MILESTONE_BADGE[item.key]) award(MILESTONE_BADGE[item.key]);
    }
    if (record.paid.length > MAX_PAID_KEYS) record.paid = record.paid.slice(-MAX_PAID_KEYS);
    for (const [key, until] of Object.entries(record.snoozed)) if (!(Date.parse(until) > now.getTime())) delete record.snoozed[key];
    if (record.moves > 0) award("first-move");
    if (options.allListingsDone) award("everywhere");
    const cleared = Boolean(options.cleared) && record.weekMoves > 0;
    if (record.goalWeek !== week && (record.weekMoves >= WEEKLY_GOAL || cleared)) {
      record.streak = record.goalWeek === weekBefore(now, timeZone) ? record.streak + 1 : 1;
      record.goalWeek = week;
      record.bestStreak = Math.max(record.bestStreak, record.streak);
      outcome.goalMet = true;
      if (record.streak >= 4) award("streak-4");
      if (record.streak >= 12) award("streak-12");
    }
    if (cleared) award("clean-desk");
    const after = levelIndex(record.points);
    if (after > before) outcome.levelUp = LEVELS[after].name;
    record.updatedAt = now.toISOString();
    outcome.progress = progressView(record, now, timeZone);
  });
  return outcome;
}

/** "Not now": hides a move until the given time. Costs nothing and pays nothing. */
export function snoozeMove(userId: string, key: string, until: Date, options: { now?: Date; timeZone: string }): void {
  const now = options.now ?? new Date();
  writeDb((db) => {
    let record = db.officerProgress.find((item) => item.userId === userId);
    if (!record) {
      record = emptyRecord(userId, now, weekOf(now, options.timeZone));
      db.officerProgress.push(record);
    }
    record.snoozed[key] = until.toISOString();
    record.updatedAt = now.toISOString();
  });
}
