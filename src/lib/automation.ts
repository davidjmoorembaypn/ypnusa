import { PAUSED_AT_SEND } from "./outreach-pause";
import { appendAnalytics, persistFollowUpsBatch, readDb, writeDb } from "./db";
import { canContact } from "./consent";
import { automationDailyLimitFor, resolveOfficerEntitlement } from "./entitlements";
import { generateId } from "./id";
import { inContractEmailsOn, IN_CONTRACT_DELAY_DAYS, IN_CONTRACT_SUMMARY, isInContractPlan, isStatusUpdatePlan, STATUS_UPDATE_SUMMARY, statusUpdateStage } from "./in-contract-emails";
import { followUpKindForPlan, followUpsAllowed, LOAN_STAGE_LABEL, stageForLead, stageStopReason } from "./loan-stage";
import { deliverOutreach, OutreachBlockedError, OutreachHeldError, OutreachNotConfiguredError } from "./outreach";
import { answersTextsFor } from "./sms-ready";
import { buildZipContext } from "./agents/zipContext";
import { buildCountyEvents } from "./agents/countyEvents";
import { scoreLead, type Lead } from "./agents/predictiveAgent";
import { buildPersonalization, type PersonalizationSummary } from "./personalization/personalizationEngine";
import { isNumberStopped } from "./sms-stops";
import type {
  BorrowerAnswers,
  BorrowerLeadRecord,
  FollowUpPlan,
  ScheduledFollowUpRecord,
} from "./types";

const ROLLING_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How many follow-ups this officer has already had sent in the last rolling
 * day, across all their leads — the counter automationDailyLimitFor's cap
 * applies against. Pure read over the current snapshot; the caller re-checks
 * against a fresh snapshot per job, so this doesn't need to be exact under
 * concurrent runs, only close enough to stop a runaway automation loop.
 */
function officerSentInLastDay(db: ReturnType<typeof readDb>, officerId: string): number {
  const cutoff = Date.now() - ROLLING_DAY_MS;
  const leadIds = new Set(
    db.borrowerLeads.filter((lead) => lead.assignedLoId === officerId).map((lead) => lead.id),
  );
  return db.followUps.filter(
    (job) =>
      job.status === "sent" &&
      leadIds.has(job.borrowerLeadId) &&
      job.sentAt &&
      new Date(job.sentAt).getTime() >= cutoff,
  ).length;
}

/**
 * Best-effort ZIP-derived personalization for outreach copy — same
 * computation /api/personalize already performs. Never throws and never
 * blocks delivery: returns undefined when the lead has no ZIP (not
 * currently collected by intake) or a provider call fails.
 */
async function resolveOutreachPersonalization(
  lead: BorrowerLeadRecord,
): Promise<PersonalizationSummary | undefined> {
  const zip = lead.answers.zip;
  if (!zip) return undefined;

  try {
    const zipContext = await buildZipContext(zip);
    const countyEvents = await buildCountyEvents(zipContext.county, zipContext);
    const leadForScoring: Lead = {
      id: lead.id,
      name: lead.answers.name ?? "Borrower",
      email: lead.answers.email,
      phone: lead.answers.phone,
      zip,
      tags: [lead.answers.loanProgram],
      createdAt: lead.createdAt,
    };
    const predictive = scoreLead(leadForScoring, zipContext, countyEvents);
    return buildPersonalization({ zipContext, countyEvents, predictive });
  } catch (error) {
    console.error("[automation] outreach personalization lookup failed", error);
    return undefined;
  }
}

export function demoDayMilliseconds(): number {
  if (process.env.LOANPILOT_DEMO_MODE === "1") {
    /** Two minutes substitutes for twenty-four hours in investor demos */
    return 120_000;
  }

  const minutes = Number(process.env.LOANPILOT_DEMO_DAY_MINUTES ?? "");
  if (Number.isFinite(minutes) && minutes > 0) {
    return minutes * 60_000;
  }

  return 86_400_000;
}

function offsetSinceNow(plan: FollowUpPlan): number {
  const day = demoDayMilliseconds();

  switch (plan) {
    case "immediate_confirmation_email":
    case "immediate_sms_ack":
      return 0;
    case "day_1_educational_email":
      return day;
    case "day_3_book_call_email":
      return day * 3;
    case "day_5_urgency_email":
      return day * 5;
    case "day_30_check_in":
      return day * 30;
    case "day_60_check_in":
      return day * 60;
    case "day_90_check_in":
      return day * 90;
    case "in_contract_checklist_email":
    case "in_contract_home_prep_email":
      return day * IN_CONTRACT_DELAY_DAYS[plan];
    case "in_contract_status_processing":
    case "in_contract_status_underwriting":
    case "in_contract_status_clear_to_close":
      return 0;
    default:
      return plan satisfies never;
  }
}

const nurtureCopy: Record<FollowUpPlan, string> = {
  immediate_confirmation_email:
    "Thanks for trusting YPN USA—disclosures are staged and your loan officer inbox just lit up.",
  immediate_sms_ack:
    "SMS handshake fired (Twilio-compatible placeholder)—borrower can reply STOP any time.",
  day_1_educational_email:
    "Education drip: underwriting checklist + video explainer comparing term vs amortization deltas.",
  day_3_book_call_email:
    "Conversion nudge—highlight three live consultation blocks mirrored from LOS calendar placeholders.",
  day_5_urgency_email:
    "Momentum reminder—pair live pricing volatility with LOS-ready document requests.",
  day_30_check_in: "30-day borrower readiness check-in.",
  day_60_check_in: "60-day purchase or refinance timeline check-in.",
  day_90_check_in: "90-day mortgage game-plan refresh.",
  in_contract_checklist_email: IN_CONTRACT_SUMMARY.in_contract_checklist_email,
  in_contract_home_prep_email: IN_CONTRACT_SUMMARY.in_contract_home_prep_email,
  ...STATUS_UPDATE_SUMMARY,
};

/**
 * The follow-up emails a lead captured in a Cerebro chat gets, when the server setting below is
 * on. A subset of the form journey:
 * - No instant email or text: the chat itself answered the borrower, and Cerebro may already
 *   have queued its own first reply.
 * - No texts at all, so a chat lead is only ever emailed.
 * - Not the day-5 "timing and rates can change quickly" email.
 */
export const CHAT_LEAD_JOURNEY_PLANS: readonly FollowUpPlan[] = [
  "day_1_educational_email",
  "day_3_book_call_email",
  "day_30_check_in",
  "day_60_check_in",
  "day_90_check_in",
];

/**
 * Off unless the server sets CHAT_LEAD_JOURNEY_ENABLED=true. Chat leads were never emailed on a
 * schedule before, so turning this on raises how many emails go out.
 */
export function chatLeadJourneyEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CHAT_LEAD_JOURNEY_ENABLED?.trim().toLowerCase() === "true";
}

export function scheduleBorrowerJourney(
  borrowerLeadId: string,
  answers: BorrowerAnswers,
  options?: { /** Only these steps are queued. Default: the whole journey. */ plans?: readonly FollowUpPlan[] },
): ScheduledFollowUpRecord[] {
  if (answers.contactConsent !== true) return [];

  // A message is only queued for a channel the borrower actually gave an address for. (Before,
  // a missing phone or email was replaced by a placeholder and the message was sent to it.)
  const email = answers.email?.trim();
  const phone = answers.phone?.trim();

  const allPlans: FollowUpPlan[] = [
    "immediate_confirmation_email",
    "immediate_sms_ack",
    "day_1_educational_email",
    "day_3_book_call_email",
    "day_5_urgency_email",
    "day_30_check_in",
    "day_60_check_in",
    "day_90_check_in",
  ];
  const wanted = options?.plans;
  const plans = allPlans
    .filter((plan) => !wanted || wanted.includes(plan))
    .filter((plan) => (plan === "immediate_sms_ack" ? Boolean(phone) : Boolean(email)));
  if (plans.length === 0) return [];

  const anchor = Date.now();
  const created: ScheduledFollowUpRecord[] = plans.map((plan) => ({
    id: generateId("fu"),
    borrowerLeadId,
    plan,
    channel: plan === "immediate_sms_ack" ? "sms" : "email",
    recipient: (plan === "immediate_sms_ack" ? phone : email) as string,
    scheduledAt: new Date(anchor + offsetSinceNow(plan)).toISOString(),
    status: "pending",
    bodySummary: nurtureCopy[plan],
    createdAt: new Date().toISOString(),
  }));

  persistFollowUpsBatch(created);
  return created;
}

/**
 * A step this many days past the day it was meant for is dropped, never sent late: after an outage
 * a borrower must not get "I received your request" or a day-1 note a week afterwards.
 */
export const FOLLOW_UP_STALE_AFTER_DAYS = 3;

/** When the step was meant to go out. Not `scheduledAt`, which moves each time a job is held and retried. */
function meantFor(job: ScheduledFollowUpRecord): number {
  return Date.parse(job.createdAt) + offsetSinceNow(job.plan);
}

/** Why a late step must not go out: too old, or a later check-in to the same borrower is due as well. */
function lateReason(job: ScheduledFollowUpRecord, followUps: ScheduledFollowUpRecord[], now: number): string | null {
  if (now - meantFor(job) > FOLLOW_UP_STALE_AFTER_DAYS * demoDayMilliseconds()) return "Skipped: too late to send.";
  if (!/^day_/.test(job.plan)) return null;
  const newerDue = followUps.some(
    (other) =>
      other.id !== job.id &&
      other.borrowerLeadId === job.borrowerLeadId &&
      /^day_/.test(other.plan) &&
      (other.status === "pending" || other.status === "sending") &&
      meantFor(other) > meantFor(job) &&
      meantFor(other) <= now,
  );
  return newerDue ? "Skipped: a newer check-in is due too, so only that one is sent." : null;
}

/** Why a job was cancelled, for the officer's follow-up list. */
function cancelReason(reason: "opted_out" | "no_consent" | "location_unknown"): string {
  if (reason === "opted_out") return "Cancelled: borrower opted out.";
  if (reason === "location_unknown") return "Cancelled: no ZIP code on file, so the borrower's local time isn't known.";
  return "Cancelled: no contact consent.";
}

/**
 * The last check before a claimed follow-up goes out, on a fresh read of the store:
 * - the job must still be the one this run claimed (nothing cancelled it meanwhile);
 * - the borrower must not have opted out of this channel since the first check;
 * - the loan stage must still allow it (no drip once an application is in, nothing to Closed or Lost);
 * - a drip job created before the borrower booked a call is dropped, because booking is what
 *   it asks for. Booking cancels pending jobs itself; this covers calls booked before that
 *   code existed and a job already claimed when the booking landed.
 * Returns why it must not go out, or null.
 */
function sendTimeStop(jobId: string, now: Date): { message: string; event: string } | null {
  const db = readDb();
  const job = db.followUps.find((item) => item.id === jobId);
  if (!job || job.status !== "sending") return { message: "Cancelled before sending.", event: "cancelled_before_send" };
  const late = lateReason(job, db.followUps, now.getTime());
  if (late) return { message: late, event: "too_late" };
  const lead = db.borrowerLeads.find((item) => item.id === job.borrowerLeadId);
  const decision = canContact({
    db,
    borrowerLeadId: job.borrowerLeadId,
    channel: job.channel,
    legacyConsent: lead?.answers.contactConsent === true,
    zip: lead?.answers.zip,
    now,
  });
  if (job.channel === "sms" && isNumberStopped(db, job.recipient)) return { message: "Cancelled: the number replied STOP.", event: "opted_out" };
  if (!decision.allowed && decision.reason !== "quiet_hours") {
    return { message: cancelReason(decision.reason), event: decision.reason };
  }
  if (lead?.outreachPausedAt) return { message: PAUSED_AT_SEND, event: "outreach_paused" };
  // The loan stage the officer set (src/lib/loan-stage.ts): drip emails stop once an application
  // is in, and nothing goes out on its own to a Closed or Lost lead.
  const stage = stageForLead(db.crmLeads, job.borrowerLeadId);
  if (!followUpsAllowed(stage, followUpKindForPlan(job.plan))) {
    return { message: `Cancelled: ${stageStopReason(stage)}.`, event: "loan_stage" };
  }
  if ((isInContractPlan(job.plan) || isStatusUpdatePlan(job.plan)) && !inContractEmailsOn(db.loanOfficers.find((item) => item.id === lead?.assignedLoId))) {
    return { message: "Cancelled: the loan officer turned off in-contract emails.", event: "in_contract_off" };
  }
  // A status note is only true for the stage it describes.
  if (isStatusUpdatePlan(job.plan) && stage !== statusUpdateStage(job.plan)) {
    return { message: `Cancelled: the loan moved on to ${LOAN_STAGE_LABEL[stage]}.`, event: "loan_stage" };
  }
  if (!job.plan.startsWith("immediate_")) {
    const booked = db.appointments.some(
      (appointment) =>
        appointment.borrowerLeadId === job.borrowerLeadId &&
        appointment.status !== "cancelled" &&
        appointment.createdAt >= job.createdAt,
    );
    if (booked) return { message: "Cancelled: the borrower already booked a call.", event: "already_booked" };
  }
  return null;
}

export async function processDueFollowUps(options?: {
  borrowerLeadId?: string;
  limit?: number;
  /** Clock override for tests; defaults to the real time. */
  now?: Date;
}): Promise<{
  processed: number;
  failed: number;
  events: string[];
}> {
  let processed = 0;
  let failed = 0;
  const events: string[] = [];
  const claimedIds: string[] = [];
  const limit = Math.max(1, Math.min(options?.limit ?? 50, 100));

  const clock = options?.now ?? new Date();
  writeDb((db) => {
    const now = clock.getTime();
    for (const job of db.followUps) {
      if (claimedIds.length >= limit) break;
      if (job.status !== "pending") continue;
      if (options?.borrowerLeadId && job.borrowerLeadId !== options.borrowerLeadId) continue;
      if (new Date(job.scheduledAt).getTime() > now) continue;
      job.status = "sending";
      job.attemptCount = (job.attemptCount ?? 0) + 1;
      claimedIds.push(job.id);
    }
  });

  for (const jobId of claimedIds) {
    const snapshot = readDb();
    const job = snapshot.followUps.find((item) => item.id === jobId);
    const lead = job
      ? snapshot.borrowerLeads.find((item) => item.id === job.borrowerLeadId)
      : undefined;
    const officer = lead
      ? snapshot.loanOfficers.find((item) => item.id === lead.assignedLoId)
      : undefined;

    if (!job || !lead || !officer) {
      writeDb((db) => {
        const current = db.followUps.find((item) => item.id === jobId);
        if (!current) return;
        current.status = "failed";
        current.lastError = "Lead or assigned MLO context is missing.";
      });
      failed += 1;
      continue;
    }

    // Consent ledger and quiet hours (src/lib/consent.ts): an opt-out cancels the job,
    // a text due overnight waits for the borrower's morning, the instant reply included.
    const decision = canContact({
      db: snapshot,
      borrowerLeadId: lead.id,
      channel: job.channel,
      legacyConsent: lead.answers.contactConsent === true,
      zip: lead.answers.zip,
      now: clock,
    });
    if (!decision.allowed) {
      writeDb((db) => {
        const current = db.followUps.find((item) => item.id === jobId);
        if (!current) return;
        if (decision.reason === "quiet_hours") {
          current.status = "pending";
          current.attemptCount = Math.max(0, (current.attemptCount ?? 1) - 1);
          current.scheduledAt = decision.retryAt;
          current.lastError = "Deferred: outside the hours texts are allowed where the borrower lives.";
        } else {
          current.status = "cancelled";
          current.lastError = cancelReason(decision.reason);
        }
      });
      events.push(`${job.plan}:${job.channel}:${decision.reason}`);
      continue;
    }

    // Tier-scaled automation cap (see entitlements.ts). A no-op for every
    // officer today, since entitlementTier is never populated yet — see
    // resolveOfficerEntitlement's doc comment — but real and enforced the
    // moment a live entitlement sync starts writing that field.
    const dailyLimit = automationDailyLimitFor(resolveOfficerEntitlement(officer));
    if (officerSentInLastDay(snapshot, officer.id) >= dailyLimit) {
      writeDb((db) => {
        const current = db.followUps.find((item) => item.id === jobId);
        if (!current) return;
        // Not a failure — retry once the rolling window has room again.
        current.status = "pending";
        current.scheduledAt = new Date(Date.now() + ROLLING_DAY_MS / 24).toISOString();
        current.lastError = "Deferred: daily automation limit reached for this plan.";
      });
      events.push(`${job.plan}:${job.channel}:automation_limit_deferred`);
      continue;
    }

    try {
      const personalization = await resolveOutreachPersonalization(lead);
      // Personalization awaits network lookups, so a STOP, an unsubscribe or a booking can land
      // in between. Look again right before the send and drop the job if any of them did.
      const lateStop = sendTimeStop(jobId, clock);
      if (lateStop) {
        writeDb((db) => {
          const current = db.followUps.find((item) => item.id === jobId);
          if (!current) return;
          current.status = "cancelled";
          current.lastError = lateStop.message;
        });
        events.push(`${job.plan}:${job.channel}:${lateStop.event}`);
        continue;
      }
      const invitedReply = job.plan === "immediate_sms_ack" && answersTextsFor(officer);
      const delivery = await deliverOutreach(job, { lead, officer, personalization }, clock);
      writeDb((db) => {
        const current = db.followUps.find((item) => item.id === jobId);
        if (!current) return;
        current.status = "sent";
        current.sentAt = new Date().toISOString();
        current.deliveryProvider = delivery.provider;
        current.providerMessageId = delivery.messageId;
        current.lastError = undefined;
        if (invitedReply) current.invitedReply = true;
      });
      processed += 1;
      events.push(`${job.plan}:${job.channel}:${delivery.provider}`);
    } catch (error) {
      if (error instanceof OutreachNotConfiguredError || error instanceof OutreachHeldError) {
        // Not the lead's fault and not a failed attempt: hold the job until a provider exists, or
        // until the send gate says it may go.
        writeDb((db) => {
          const current = db.followUps.find((item) => item.id === jobId);
          if (!current) return;
          current.status = "pending";
          current.attemptCount = Math.max(0, (current.attemptCount ?? 1) - 1);
          const retryAt = error instanceof OutreachHeldError ? error.retryAt : undefined;
          current.scheduledAt = retryAt ?? new Date(Date.now() + 60 * 60_000).toISOString();
          current.lastError = error.message;
        });
        events.push(`${job.plan}:${job.channel}:${error instanceof OutreachHeldError ? "held" : "provider_not_configured"}`);
        continue;
      }
      if (error instanceof OutreachBlockedError) {
        // The compliance checks refused it (no NMLS ID, wrong state, or the wording): it is
        // not sent and not retried. Later steps are checked again when they come due.
        writeDb((db) => {
          const current = db.followUps.find((item) => item.id === jobId);
          if (!current) return;
          current.status = "cancelled";
          current.lastError = `Not sent: ${error.reason}`.slice(0, 500);
        });
        events.push(`${job.plan}:${job.channel}:blocked`);
        continue;
      }
      const message = error instanceof Error ? error.message : "Unknown outreach delivery failure.";
      writeDb((db) => {
        const current = db.followUps.find((item) => item.id === jobId);
        if (!current) return;
        const attempts = current.attemptCount ?? 1;
        current.status = attempts >= 3 ? "failed" : "pending";
        current.scheduledAt = new Date(Date.now() + attempts * 60_000).toISOString();
        current.lastError = message.slice(0, 500);
      });
      failed += 1;
      events.push(`${job.plan}:${job.channel}:failed`);
    }
  }

  if (processed > 0) {
    appendAnalytics({
      type: "followup_processed",
      payload: { processedCount: processed, failedCount: failed, previews: events },
    });
  }

  return { processed, failed, events };
}
