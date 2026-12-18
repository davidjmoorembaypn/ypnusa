import { dueMilestone } from "../past-client-checkins";
import { isTestLead } from "../test-leads";
import type { LeadContext } from "./context";

/**
 * Signals: things that happened to one lead, worked out from records the platform already holds.
 * Nothing here is bought or looked up elsewhere, and nothing is about the person's family, age or
 * where they live. "loan_milestone" is the only life event, and it is about the loan.
 *
 * `source` is always "platform" today. A later outside feed would add its own source and types
 * without changing how signals are used.
 */
export type LeadSignalType =
  | "returned"
  | "asked_for_rates"
  | "asked_for_prequal"
  | "booked"
  | "missed_call"
  | "gone_quiet"
  | "loan_milestone";

export interface LeadSignal {
  leadId: string;
  officerId: string;
  type: LeadSignalType;
  /** ISO time. */
  occurredAt: string;
  source: "platform";
  /** loan_milestone only: the milestone id ("6mo", "1yr"). */
  detail?: string;
}

/** A signal counts as fresh for this many days. */
export const SIGNAL_FRESH_DAYS = 3;
/** Days of silence before a lead counts as gone quiet, or a new message counts as a return. */
export const QUIET_DAYS = 7;
/** After this long a quiet lead is no longer flagged: it is cold, not newly quiet. */
export const QUIET_MAX_DAYS = 30;
export const MISSED_CALL_MAX_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Milliseconds for an ISO time, or undefined when it is missing or unreadable. */
function ms(iso: string | undefined): number | undefined {
  const value = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(value) ? undefined : value;
}

function isFresh(at: number | undefined, now: number): at is number {
  return at !== undefined && at <= now && now - at <= SIGNAL_FRESH_DAYS * DAY_MS;
}

/**
 * The latest contact by the officer that the platform recorded: a chat message they typed during
 * a takeover, a queue item sent to the borrower, or a stage change. A call or email made outside
 * the platform is not seen, so callers say "no contact recorded", never "no contact".
 */
export function officerContactAt(ctx: LeadContext): string | undefined {
  const times = [
    ...(ctx.chat?.messages.filter((item) => item.author === "officer").map((item) => item.createdAt) ?? []),
    ...ctx.actions.map((item) => item.sentAt),
    ctx.crm?.stageUpdatedAt,
  ];
  let latest: string | undefined;
  for (const iso of times) {
    const at = ms(iso);
    if (at !== undefined && (latest === undefined || at > Date.parse(latest))) latest = iso;
  }
  return latest;
}

export function signalsForLead(ctx: LeadContext, now: Date): LeadSignal[] {
  const { lead, stage } = ctx;
  if (isTestLead(lead)) return [];
  const nowMs = now.getTime();
  const signals: LeadSignal[] = [];
  const add = (type: LeadSignalType, at: number, detail?: string) => {
    signals.push({
      leadId: lead.id,
      officerId: lead.assignedLoId,
      type,
      occurredAt: new Date(at).toISOString(),
      source: "platform",
      ...(detail ? { detail } : {}),
    });
  };

  if (stage === "closed") {
    // The date the loan was marked Closed. Without one there is no anniversary to go by.
    const closedAt = ms(ctx.crm?.stageUpdatedAt);
    const milestone = closedAt === undefined ? undefined : dueMilestone(new Date(closedAt), now);
    if (milestone) add("loan_milestone", milestone.dueAt.getTime(), milestone.id);
    return signals;
  }
  // In contract the borrower is already working with the officer; lost leads are left alone.
  if (stage !== "new_lead" && stage !== "contacted") return [];

  const messages = ctx.chat?.messages ?? [];
  const borrowerTimes = messages.filter((item) => item.role === "user").map((item) => ms(item.createdAt)).filter((at): at is number => at !== undefined);
  const lastBorrowerMessage = borrowerTimes.length ? Math.max(...borrowerTimes) : undefined;
  const contactAt = ms(officerContactAt(ctx));

  // returned: among the fresh messages, a borrower message whose previous message in the chat is at
  // least a week older. Walking back through every fresh message keeps the signal when the
  // borrower carried on talking after coming back.
  for (let i = messages.length - 1; i > 0; i -= 1) {
    const at = ms(messages[i].createdAt);
    if (!isFresh(at, nowMs)) break;
    if (messages[i].role !== "user") continue;
    const before = ms(messages[i - 1].createdAt);
    if (before !== undefined && at - before >= QUIET_DAYS * DAY_MS) {
      add("returned", at);
      break;
    }
  }

  const ratesAt = ms(lead.rateAlerts?.optedInAt);
  if (lead.rateAlerts && !lead.rateAlerts.optedOutAt && isFresh(ratesAt, nowMs)) add("asked_for_rates", ratesAt);

  const prequalAt = ms(lead.prequalRequest?.requestedAt);
  if (isFresh(prequalAt, nowMs)) add("asked_for_prequal", prequalAt);

  // Calls: at most one "booked" and one "missed_call" per lead, each for the latest call of its
  // kind. A call still ahead means the borrower rebooked, so an older missed call is not raised.
  const calls = ctx.appointments
    .filter((item) => item.status !== "cancelled")
    .map((item) => ({ start: ms(item.start), createdAt: ms(item.createdAt) }))
    .filter((item): item is { start: number; createdAt: number | undefined } => item.start !== undefined);
  const callAhead = calls.some((item) => item.start > nowMs);
  const bookedAt = calls
    .filter((item) => item.start > nowMs && isFresh(item.createdAt, nowMs))
    .map((item) => item.createdAt as number)
    .sort((x, y) => y - x)[0];
  if (bookedAt !== undefined) add("booked", bookedAt);
  const missedAt = calls
    .filter((item) => {
      const sinceStart = nowMs - item.start;
      const noContactSince = contactAt === undefined || contactAt <= item.start;
      return sinceStart > DAY_MS && sinceStart <= MISSED_CALL_MAX_DAYS * DAY_MS && noContactSince;
    })
    .map((item) => item.start)
    .sort((x, y) => y - x)[0];
  if (stage === "new_lead" && !callAhead && missedAt !== undefined) add("missed_call", missedAt);

  // gone_quiet: nothing from the borrower for a week (or since the lead came in), no call ahead,
  // just held or just missed to explain it, and no contact recorded this week.
  const createdAt = ms(lead.createdAt);
  const callJustPassed = calls.some((item) => item.start <= nowMs && nowMs - item.start <= DAY_MS);
  if (createdAt !== undefined && !callAhead && !callJustPassed && !signals.some((signal) => signal.type === "missed_call")) {
    const lastActivity = Math.max(createdAt, lastBorrowerMessage ?? createdAt);
    const quietFor = nowMs - lastActivity;
    const contactedThisWeek = contactAt !== undefined && nowMs - contactAt < QUIET_DAYS * DAY_MS;
    if (quietFor >= QUIET_DAYS * DAY_MS && quietFor <= QUIET_MAX_DAYS * DAY_MS && !contactedThisWeek) {
      add("gone_quiet", lastActivity + QUIET_DAYS * DAY_MS);
    }
  }

  return signals;
}
