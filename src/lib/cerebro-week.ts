import { officerTimeZone } from "@/lib/appointments";
import { officerForEmail } from "@/lib/cerebro-queue";
import { readDb } from "@/lib/db";
import { officerForViewer } from "@/lib/google-calendar";
import { LOAN_STAGE_LABEL } from "@/lib/loan-stage";
import { localDay, localHour } from "@/lib/officer-local-time";
import { buildValueSummary } from "@/lib/value-summary";

/**
 * "Cerebro's week": what Cerebro got done for this officer since Monday (their Monday, the same
 * week their own moves are counted in), as counts from their own account. The other half of the game: the officer sees the work they didn't have to do.
 * No estimate of hours or money, and nothing Cerebro didn't really do.
 */
export interface CerebroWeek {
  total: number;
  lines: Array<{ count: number; text: string }>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days, with a fraction, since the officer's Monday began. */
export function daysSinceMonday(now: Date, timeZone: string): number {
  const day = new Date(`${localDay(now, timeZone)}T12:00:00Z`).getUTCDay();
  const minutes = Number(new Intl.DateTimeFormat("en-US", { timeZone, minute: "numeric" }).format(now));
  return ((day + 6) % 7) + (localHour(now, timeZone) + minutes / 60) / 24;
}

export function cerebroWeekFor(viewer: { sub: string; email: string; role: string }, now: Date = new Date()): CerebroWeek {
  const officer = officerForEmail(viewer.email) ?? officerForViewer(viewer);
  if (!officer) return { total: 0, lines: [] };
  const db = readDb();
  const days = daysSinceMonday(now, officerTimeZone(officer));
  const since = now.getTime() - days * DAY_MS;
  const recent = (iso: string | undefined) => Boolean(iso) && Date.parse(iso as string) >= since && Date.parse(iso as string) <= now.getTime();
  const summary = buildValueSummary(db, officer, now, days);
  const drafts = db.cerebroActions.filter(
    (action) => action.loId === officer.id && recent(action.createdAt) && action.kind !== "callback_request" && action.kind !== "prequal_request" && action.status !== "sent",
  ).length;
  const stages = db.crmLeads.filter((crm) => crm.assignedLoId === officer.id && crm.stageSetBy === "cerebro" && recent(crm.stageUpdatedAt)).length;
  const lines = [
    { count: summary.emailsSent, text: summary.emailsSent === 1 ? "email sent to your borrowers" : "emails sent to your borrowers" },
    { count: summary.callsBooked, text: summary.callsBooked === 1 ? "call put on your calendar" : "calls put on your calendar" },
    { count: drafts, text: drafts === 1 ? "message written for you" : "messages written for you" },
    { count: stages, text: `${stages === 1 ? "borrower" : "borrowers"} moved to ${LOAN_STAGE_LABEL.contacted}` },
  ].filter((line) => line.count > 0);
  return { total: lines.reduce((sum, line) => sum + line.count, 0), lines };
}
