import { zipToState } from "@/lib/compliance/zip-state";
import { CEREBRO_POLICY, type TextingHours } from "./policy";

/**
 * Whether it is a legal hour to text someone, by the clock where they are. Fails closed: with no
 * time zone, or one that is not a real place name, the answer is "no".
 */

const EASTERN = "America/New_York";
const CENTRAL = "America/Chicago";
const MOUNTAIN = "America/Denver";
const PACIFIC = "America/Los_Angeles";

/** Every time zone in use in a state. With several, all of them must be inside the hours. */
const STATE_ZONES: Readonly<Record<string, readonly string[]>> = {
  AL: [CENTRAL], AK: ["America/Anchorage", "America/Adak"], AR: [CENTRAL], AZ: ["America/Phoenix", MOUNTAIN], CA: [PACIFIC], CO: [MOUNTAIN],
  CT: [EASTERN], DC: [EASTERN], DE: [EASTERN], FL: [EASTERN, CENTRAL], GA: [EASTERN], GU: ["Pacific/Guam"], HI: ["Pacific/Honolulu"],
  IA: [CENTRAL], ID: ["America/Boise", PACIFIC], IL: [CENTRAL], IN: ["America/Indiana/Indianapolis", CENTRAL], KS: [CENTRAL, MOUNTAIN],
  KY: [EASTERN, CENTRAL], LA: [CENTRAL], MA: [EASTERN], MD: [EASTERN], ME: [EASTERN], MI: ["America/Detroit", CENTRAL], MN: [CENTRAL],
  MO: [CENTRAL], MS: [CENTRAL], MT: [MOUNTAIN], NC: [EASTERN], ND: [CENTRAL, MOUNTAIN], NE: [CENTRAL, MOUNTAIN], NH: [EASTERN], NJ: [EASTERN],
  NM: [MOUNTAIN], NV: [PACIFIC, MOUNTAIN], NY: [EASTERN], OH: [EASTERN], OK: [CENTRAL], OR: [PACIFIC, "America/Boise"], PA: [EASTERN],
  PR: ["America/Puerto_Rico"], RI: [EASTERN], SC: [EASTERN], SD: [CENTRAL, MOUNTAIN], TN: [CENTRAL, EASTERN], TX: [CENTRAL, MOUNTAIN],
  UT: [MOUNTAIN], VA: [EASTERN], VI: ["America/St_Thomas"], VT: [EASTERN], WA: [PACIFIC], WI: [CENTRAL], WV: [EASTERN], WY: [MOUNTAIN],
};

/** The state and its time zones for a ZIP code. Empty when the ZIP code is missing or unknown, which holds the text. */
export function whereabouts(zip: string | undefined): { state?: string; timeZones: readonly string[] } {
  const state = zipToState(zip ?? "") ?? undefined;
  return state ? { state, timeZones: STATE_ZONES[state] ?? [] } : { timeZones: [] };
}

const formatters = new Map<string, Intl.DateTimeFormat | null>();

/**
 * A formatter for a place name such as "America/Chicago", or null. Refuses offsets ("+05:00") and
 * "UTC" even though the platform accepts them: they do not follow daylight saving where the person
 * is, and "UTC" is this app's placeholder for "nobody said".
 */
function formatterFor(timeZone: unknown): Intl.DateTimeFormat | null {
  if (typeof timeZone !== "string" || !/^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+$/.test(timeZone) || /^etc\//i.test(timeZone)) return null;
  const known = formatters.get(timeZone);
  if (known !== undefined) return known;
  let made: Intl.DateTimeFormat | null = null;
  try {
    made = new Intl.DateTimeFormat("en-US", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
  } catch {
    // Not a time zone: stays null, so nothing is sent.
  }
  // Names come from our own table or an officer's settings, but a bounded map costs nothing.
  if (formatters.size < 200) formatters.set(timeZone, made);
  return made;
}

export function isRealTimeZone(timeZone: unknown): boolean {
  return formatterFor(timeZone) !== null;
}

interface LocalMoment {
  year: number;
  month: number;
  day: number;
  /** 0 is Sunday. */
  weekday: number;
  minutes: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function localMoment(now: Date, formatter: Intl.DateTimeFormat): LocalMoment {
  const parts = Object.fromEntries(formatter.formatToParts(now).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    weekday: WEEKDAYS.indexOf(parts.weekday), minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Day of the month of the nth given weekday (n from 1), or the last one when n is -1. */
function nthWeekday(year: number, month: number, weekday: number, n: number): number {
  if (n > 0) return 1 + ((7 + weekday - new Date(Date.UTC(year, month - 1, 1)).getUTCDay()) % 7) + (n - 1) * 7;
  const last = new Date(Date.UTC(year, month, 0));
  return last.getUTCDate() - ((7 + last.getUTCDay() - weekday) % 7);
}

/** The eleven US federal holidays (5 U.S.C. 6103), and the weekday one is observed on when it falls on a weekend. */
export function isFederalHoliday(year: number, month: number, day: number): boolean {
  const moving: Array<[number, number, number]> = [[1, 1, 3], [2, 1, 3], [5, 1, -1], [9, 1, 1], [10, 1, 2], [11, 4, 4]];
  if (moving.some(([m, weekday, n]) => m === month && nthWeekday(year, m, weekday, n) === day)) return true;
  const fixed: Array<[number, number]> = [[1, 1], [6, 19], [7, 4], [11, 11], [12, 25]];
  // The next year's New Year's Day can be observed on December 31 of this one.
  return [year, year + 1].some((y) =>
    fixed.some(([m, d]) => {
      const date = new Date(Date.UTC(y, m - 1, d));
      const isThat = (value: Date) => value.getUTCFullYear() === year && value.getUTCMonth() + 1 === month && value.getUTCDate() === day;
      const shift = date.getUTCDay() === 6 ? -1 : date.getUTCDay() === 0 ? 1 : 0;
      return isThat(date) || isThat(new Date(date.getTime() + shift * 86_400_000));
    }),
  );
}

export function hoursFor(state: string | undefined): TextingHours {
  if (!state) return CEREBRO_POLICY.sms.unknownStateHours;
  return CEREBRO_POLICY.sms.stateHours[state] ?? CEREBRO_POLICY.sms.federalHours;
}

function openAt(now: Date, formatter: Intl.DateTimeFormat, hours: TextingHours): boolean {
  const local = localMoment(now, formatter);
  if (local.weekday < 0 || !Number.isFinite(local.minutes)) return false;
  if (!hours.holidays && isFederalHoliday(local.year, local.month, local.day)) return false;
  const window = local.weekday === 0 ? hours.sunday : local.weekday === 6 ? hours.saturday : hours.weekday;
  return window !== null && local.minutes >= window[0] * 60 && local.minutes < window[1] * 60;
}

export type TextingHoursDecision =
  | { open: true }
  | { open: false; reason: "quiet_hours"; retryAt: string }
  | { open: false; reason: "time_zone_unknown" };

/** May a text go out now to someone who could be in any of these time zones? */
export function textingHoursDecision(now: Date, timeZones: readonly unknown[] | undefined, state?: string): TextingHoursDecision {
  if (!Array.isArray(timeZones) || timeZones.length === 0 || Number.isNaN(now.getTime())) return { open: false, reason: "time_zone_unknown" };
  const formatters = timeZones.map(formatterFor);
  if (formatters.some((formatter) => formatter === null)) return { open: false, reason: "time_zone_unknown" };
  const clocks = formatters as Intl.DateTimeFormat[];
  const hours = hoursFor(state);
  const open = (at: Date) => clocks.every((formatter) => openAt(at, formatter, hours));
  if (open(now)) return { open: true };
  // Quarter-hour steps: every rule above starts on the hour, and every US zone sits on whole hours.
  const step = 15 * 60_000;
  let candidate = new Date((Math.floor(now.getTime() / step) + 1) * step);
  // Six days covers the longest closed stretch (a holiday beside a Sunday) with room to spare.
  for (let i = 0; i < 6 * 24 * 4; i += 1, candidate = new Date(candidate.getTime() + step)) {
    if (open(candidate)) return { open: false, reason: "quiet_hours", retryAt: candidate.toISOString() };
  }
  // No common hour at all: treat it as not knowing where they are.
  return { open: false, reason: "time_zone_unknown" };
}
