import { readDb } from "@/lib/db";
import type { RevenueSubscriptionRecord } from "@/lib/types";

/**
 * What the dashboard's "Get live" card shows a new paying loan officer: is their ZIP code locked,
 * and when is the next charge. Read-only; it never changes a plan or a ZIP code.
 *
 * Step 1 ("Confirm your locked ZIP") is the only step built so far. Texted alerts and a live test
 * lead come later (see docs/plans/cerebro-autonomy-phase-1.md), so nothing here promises them.
 */

/** Monthly prices ($99, $199, $299 and the older $x.99 ones) whose next charge falls one month after the last. */
const STANDARD_MONTHLY_CENTS: ReadonlySet<number> = new Set([9900, 9999, 19900, 19999, 29900, 29999]);

export type ZipStepState =
  | { kind: "locked"; zip: string }
  /** Paid, but no ZIP code is held yet (none came with checkout, or it was taken first). */
  | { kind: "needs_zip" }
  /** A trial: the ZIP code picked at checkout locks at the first payment, not before. */
  | { kind: "locks_at_payment"; zip?: string };

export interface GetLiveSummary {
  zip: ZipStepState;
  /** The date of the next monthly charge (approximate to the day), when it can be told. */
  nextCharge?: { on: Date; cents: number };
}

/** The first charge date after `now` that falls a whole number of months after `startedAt`. */
export function nextMonthlyChargeDate(startedAt: string, now: Date = new Date()): Date | null {
  const start = new Date(startedAt);
  if (!Number.isFinite(start.getTime())) return null;
  for (let months = 1; months <= 600; months += 1) {
    const candidate = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
    // Stripe moves "the 31st" to the last day of a shorter month; do the same.
    const lastDay = new Date(Date.UTC(candidate.getUTCFullYear(), candidate.getUTCMonth() + 1, 0)).getUTCDate();
    candidate.setUTCDate(Math.min(start.getUTCDate(), lastDay));
    candidate.setUTCHours(start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), 0);
    if (candidate.getTime() > now.getTime()) return candidate;
  }
  return null;
}

export function summarizeGetLive(record: RevenueSubscriptionRecord, now: Date = new Date()): GetLiveSummary {
  const lockedZip = record.claimedZips[0];
  const zip: ZipStepState = lockedZip
    ? { kind: "locked", zip: lockedZip }
    : record.status === "trialing"
      ? { kind: "locks_at_payment", zip: record.pendingZip }
      : { kind: "needs_zip" };

  let nextCharge: GetLiveSummary["nextCharge"];
  const cents = record.monthlyPriceCents;
  if (record.status === "active" && !record.expiresAt && !record.lifetimeMonths && !record.addon && cents && STANDARD_MONTHLY_CENTS.has(cents)) {
    const on = nextMonthlyChargeDate(record.startedAt, now);
    if (on) nextCharge = { on, cents };
  }
  return { zip, nextCharge };
}

/** The summary for one of the viewer's own plans (the id comes from their own session's plan). */
export function getLiveSummaryForPlan(planId: string, now: Date = new Date()): GetLiveSummary | null {
  const record = readDb().revenueSubscriptions.find((subscription) => subscription.id === planId);
  return record ? summarizeGetLive(record, now) : null;
}
