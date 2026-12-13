import { isDemoOfficer } from "@/lib/crm";
import { writeDb } from "@/lib/db";
import { generateId } from "@/lib/id";
import { loanStageOf } from "@/lib/loan-stage";
import { isTestLead } from "@/lib/test-leads";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";

/**
 * Check-ins with past clients: six months after a loan closes, and on each anniversary, Cerebro
 * drafts a short "how is the home" email from the loan officer and puts it in their approval
 * inbox (/dashboard/approvals).
 *
 * It never goes out on its own. The kind is approval-only (APPROVAL_ONLY_KINDS in
 * cerebro-dispatch.ts), so the sender skips it until the officer approves, and the usual consent,
 * opt-out and compliance checks run again at send time. That is how it gets past the rule that
 * nothing automatic goes to a Closed loan (src/lib/loan-stage.ts) without loosening it: an
 * officer's own approval is what sends it.
 *
 * The draft quotes no rate, payment, home value or saving. It only invites a reply.
 *
 * Off unless PAST_CLIENT_CHECKINS_ENABLED=true in the app settings.
 */

export function pastClientCheckInsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.PAST_CLIENT_CHECKINS_ENABLED === "true";
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** A check-in is drafted only this soon after its date, so switching the setting on doesn't flood an inbox with old ones. */
export const CHECK_IN_WINDOW_DAYS = 30;
/** At most this many drafts per officer in one run. */
export const MAX_CHECK_INS_PER_OFFICER = 5;
const MAX_YEARS = 10;

const YEAR_WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] as const;

export interface CheckInMilestone {
  /** "6mo", "1yr", "2yr"... stored on the draft so each is written once. */
  id: string;
  /** "about six months", "a year", "two years". */
  elapsed: string;
  dueAt: Date;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  // 31 Aug + 6 months is the last day of February, not early March.
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/** The check-in whose date fell within the last CHECK_IN_WINDOW_DAYS, if any. */
export function dueMilestone(closedAt: Date, now: Date): CheckInMilestone | undefined {
  const candidates: CheckInMilestone[] = [{ id: "6mo", elapsed: "about six months", dueAt: addMonths(closedAt, 6) }];
  for (let year = 1; year <= MAX_YEARS; year += 1) {
    candidates.push({ id: `${year}yr`, elapsed: year === 1 ? "a year" : `${YEAR_WORDS[year - 1]} years`, dueAt: addMonths(closedAt, year * 12) });
  }
  return candidates.find((item) => {
    const age = now.getTime() - item.dueAt.getTime();
    return age >= 0 && age < CHECK_IN_WINDOW_DAYS * DAY_MS;
  });
}

export function checkInSubject(officer: Pick<LoanOfficerRecord, "name">): string {
  return `Checking in from ${officer.name}`;
}

export function checkInBody(lead: Pick<BorrowerLeadRecord, "answers">, officer: Pick<LoanOfficerRecord, "name">, milestone: Pick<CheckInMilestone, "elapsed">): string {
  const first = lead.answers.name?.trim().split(/\s+/)[0] || "there";
  const officerFirst = officer.name.trim().split(/\s+/)[0] || officer.name;
  return [
    `Hi ${first},`,
    "",
    `It has been ${milestone.elapsed} since your loan closed, so I wanted to check in. I hope everything is going well.`,
    "",
    "If anything has changed for you, or you have a question about your mortgage or your options, reply to this email and I will help.",
    "",
    "Thank you,",
    officerFirst,
  ].join("\n");
}

/**
 * The check-in draft for one closed loan, or nothing: no closing date on record, no check-in due
 * right now, no email or consent, a test lead, or this check-in was already drafted.
 */
export function checkInDraftFor(
  lead: BorrowerLeadRecord,
  officer: LoanOfficerRecord,
  closedAt: string | undefined,
  existing: readonly Pick<CerebroQueuedActionRecord, "borrowerLeadId" | "kind" | "checkInMilestone">[],
  now: Date,
): CerebroQueuedActionRecord | undefined {
  const closedMs = closedAt ? Date.parse(closedAt) : Number.NaN;
  if (Number.isNaN(closedMs)) return undefined;
  if (isTestLead(lead)) return undefined;
  if (lead.answers.contactConsent !== true) return undefined;
  if (!lead.answers.email?.trim()) return undefined;
  const milestone = dueMilestone(new Date(closedMs), now);
  if (!milestone) return undefined;
  if (existing.some((item) => item.borrowerLeadId === lead.id && item.kind === "past_client_checkin_draft" && item.checkInMilestone === milestone.id)) {
    return undefined;
  }
  const stamp = now.toISOString();
  return {
    id: generateId("cba"),
    createdAt: stamp,
    updatedAt: stamp,
    loId: lead.assignedLoId,
    borrowerLeadId: lead.id,
    kind: "past_client_checkin_draft",
    status: "awaiting_approval",
    channel: "email",
    subject: checkInSubject(officer),
    body: checkInBody(lead, officer, milestone),
    source: "follow_up_run",
    checkInMilestone: milestone.id,
  };
}

export interface PastClientCheckInSummary {
  enabled: boolean;
  drafted: number;
}

/** Drafts the check-ins that are due. Does nothing unless the setting is on. */
export function runPastClientCheckIns(now: Date = new Date()): PastClientCheckInSummary {
  if (!pastClientCheckInsEnabled()) return { enabled: false, drafted: 0 };
  let drafted = 0;
  writeDb((db) => {
    const officers = new Map(db.loanOfficers.map((officer) => [officer.id, officer]));
    const leads = new Map(db.borrowerLeads.map((lead) => [lead.id, lead]));
    const perOfficer = new Map<string, number>();
    for (const crm of db.crmLeads) {
      if (loanStageOf(crm.status) !== "closed") continue;
      const lead = leads.get(crm.borrowerLeadId);
      const officer = lead ? officers.get(lead.assignedLoId) : undefined;
      if (!lead || !officer || isDemoOfficer(officer)) continue;
      const count = perOfficer.get(officer.id) ?? 0;
      if (count >= MAX_CHECK_INS_PER_OFFICER) continue;
      // The date the loan was marked Closed. Without one there is no anniversary to go by.
      const draft = checkInDraftFor(lead, officer, crm.stageUpdatedAt, db.cerebroActions, now);
      if (!draft) continue;
      db.cerebroActions.push(draft);
      perOfficer.set(officer.id, count + 1);
      drafted += 1;
    }
  });
  return { enabled: true, drafted };
}

