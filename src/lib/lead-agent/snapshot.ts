import { isDemoOfficer } from "../crm";
import { readDb, writeDb } from "../db";
import { leadScoreGroups } from "../scoring/lead-score";
import { isTestLead } from "../test-leads";
import type { BorrowerLeadRecord, DbShape } from "../types";
import { hasBookedCall, leadContext } from "./context";

/**
 * The day-7 snapshot: once, when a lead is a week old, its readiness points by group are stored on
 * the lead. A learned score can only be fitted honestly from what was known early on; today's
 * values for an old lead already reflect how the loan ended.
 *
 * It sends nothing, shows nothing and has no setting. It stores five point totals and a time:
 * no ZIP code, name or contact detail. Recency is left out because at day 7 it is the same for
 * every lead.
 */
/**
 * Which points table the snapshot was taken with. A snapshot is written once and never redone, so
 * raise this whenever the points in scoring/lead-score.ts change: the learned score must not mix
 * snapshots taken under different tables.
 */
export const SNAPSHOT_VERSION = 1;
export const SNAPSHOT_MIN_AGE_DAYS = 7;
/** A lead older than this is never snapshotted: too much has already happened to it. */
export const SNAPSHOT_MAX_AGE_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SnapshotSummary {
  recorded: number;
}

type SnapshotSource = Pick<DbShape, "loanOfficers" | "borrowerLeads">;

/** Leads that should get their snapshot now: unsnapshotted, 7 to 14 days old, and real. */
function dueLeads(db: SnapshotSource, now: Date): BorrowerLeadRecord[] {
  const officers = new Map(db.loanOfficers.map((officer) => [officer.id, officer]));
  return db.borrowerLeads.filter((lead) => {
    if (lead.readinessSnapshot) return false;
    const age = now.getTime() - Date.parse(lead.createdAt);
    if (!(age >= SNAPSHOT_MIN_AGE_DAYS * DAY_MS && age <= SNAPSHOT_MAX_AGE_DAYS * DAY_MS)) return false;
    const officer = officers.get(lead.assignedLoId);
    // A lead whose officer has no record here (the house account) is still a real lead.
    return !((officer && isDemoOfficer(officer)) || isTestLead(lead));
  });
}

export function recordDueSnapshots(now: Date = new Date()): SnapshotSummary {
  // This runs on every five-minute tick and is due only a few times a day. A write rewrites the
  // whole store, so look first and write only when a lead is due.
  if (dueLeads(readDb(), now).length === 0) return { recorded: 0 };
  let recorded = 0;
  writeDb((db) => {
    for (const lead of dueLeads(db, now)) {
      const ctx = leadContext(db, lead);
      const groups = leadScoreGroups({ lead, chat: ctx.chat, hasAppointment: hasBookedCall(ctx), now });
      lead.readinessSnapshot = {
        version: SNAPSHOT_VERSION,
        takenAt: now.toISOString(),
        timeline: groups.timeline,
        engagement: groups.engagement,
        booked: groups.booked,
        reachable: groups.reachable,
        readiness: groups.readiness,
      };
      recorded += 1;
    }
  });
  return { recorded };
}

/**
 * For the automation tick: the snapshot must never fail the run that sends follow-ups. Returns
 * how many snapshots were recorded, or 0 when the step failed (the error goes to `onError`).
 */
export function recordDueSnapshotsSafely(
  now: Date = new Date(),
  record: (now: Date) => SnapshotSummary = recordDueSnapshots,
  onError: (error: unknown) => void = (error) => console.error("[lead-agent] day-7 snapshot failed", error),
): number {
  try {
    return record(now).recorded;
  } catch (error) {
    onError(error);
    return 0;
  }
}
