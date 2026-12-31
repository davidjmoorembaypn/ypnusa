import type { PastClientRecord } from "../types";
import type { HomeValueEstimate } from "./home-values";

/**
 * Which past clients are worth a check-in. The answer uses the loan's own numbers, and how much
 * home prices in the county have changed since closing when the file gives the home's value then
 * (home-values.ts). Nothing about the person or who lives in an area plays any part. It is shown to
 * the loan officer only, and it is a reason to call, never an offer, a rate or an eligibility decision.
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

export type PastClientFlag = { kind: "rate_gap"; points: number } | { kind: "equity"; percent: number; estimated?: boolean };

/** Compared before rounding, so 0.749 never counts as 0.75. The tiny allowance is only for how computers store decimals. */
const atLeast = (value: number, limit: number) => value >= limit - 1e-9;
const round2 = (value: number) => Math.round(value * 100) / 100;

export function pastClientFlags(client: Pick<PastClientRecord, "ratePct" | "ltvPct">, average: MarketAverage | null, estimate: Pick<HomeValueEstimate, "equityPct"> | null = null): PastClientFlag[] {
  const flags: PastClientFlag[] = [];
  if (average && client.ratePct !== undefined) {
    const points = client.ratePct - average.ratePct;
    if (atLeast(points, RATE_GAP_POINTS)) flags.push({ kind: "rate_gap", points: round2(points) });
  }
  // Today's estimate wins over the loan-to-value typed in the file, which may be years old.
  if (estimate) {
    if (atLeast(estimate.equityPct, EQUITY_PERCENT)) flags.push({ kind: "equity", percent: round2(estimate.equityPct), estimated: true });
  } else if (client.ltvPct !== undefined) {
    const percent = 100 - client.ltvPct;
    if (atLeast(percent, EQUITY_PERCENT)) flags.push({ kind: "equity", percent: round2(percent) });
  }
  return flags;
}

/** Plain words for the officer. */
export function flagLabel(flag: PastClientFlag): string {
  return flag.kind === "rate_gap" ? `Rate about ${flag.points} ${flag.points === 1 ? "point" : "points"} above the average` : `About ${Math.floor(flag.percent)}% equity, ${flag.estimated ? "estimated" : "from your file"}`;
}

/** Rate gap first (largest first), then equity (largest first), then the rest. A 0.01-point gap outweighs any equity. */
export function flagWeight(flags: readonly PastClientFlag[]): number {
  return flags.reduce((sum, flag) => sum + (flag.kind === "rate_gap" ? 1000 + flag.points * 10_000 : flag.percent), 0);
}
