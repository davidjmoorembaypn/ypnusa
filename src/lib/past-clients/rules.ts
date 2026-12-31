import type { PastClientRecord } from "../types";

/**
 * Which past clients are worth a check-in. The answer uses the loan's own numbers and nothing about
 * the person: no name, address, ZIP code or area plays any part. It is shown to the loan officer
 * only, and it is a reason to call, never an offer, a rate or an eligibility decision.
 */

/** The loan's rate is at least this many points above the public average. */
export const RATE_GAP_POINTS = 0.75;
/** At least this much estimated equity, in percent of the home's value. */
export const EQUITY_PERCENT = 20;

/** A dated public average (Freddie Mac's weekly 30-year fixed survey, from FRED). */
export interface MarketAverage {
  ratePct: number;
  date: string;
}

export type PastClientFlag = { kind: "rate_gap"; points: number } | { kind: "equity"; percent: number };

const round2 = (value: number) => Math.round(value * 100) / 100;

export function pastClientFlags(client: Pick<PastClientRecord, "ratePct" | "ltvPct">, average: MarketAverage | null): PastClientFlag[] {
  const flags: PastClientFlag[] = [];
  if (average && client.ratePct !== undefined) {
    const points = round2(client.ratePct - average.ratePct);
    if (points >= RATE_GAP_POINTS) flags.push({ kind: "rate_gap", points });
  }
  if (client.ltvPct !== undefined) {
    const percent = round2(100 - client.ltvPct);
    if (percent >= EQUITY_PERCENT) flags.push({ kind: "equity", percent });
  }
  return flags;
}

/** Plain words for the officer. */
export function flagLabel(flag: PastClientFlag): string {
  return flag.kind === "rate_gap" ? `Rate about ${flag.points} ${flag.points === 1 ? "point" : "points"} above the average` : `About ${Math.round(flag.percent)}% equity, from your file`;
}

/** Rate gap first (largest first), then equity (largest first), then the rest. */
export function flagWeight(flags: readonly PastClientFlag[]): number {
  return flags.reduce((sum, flag) => sum + (flag.kind === "rate_gap" ? 1000 + flag.points * 100 : flag.percent), 0);
}
