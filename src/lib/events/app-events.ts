import { getPricingTier } from "@/lib/pricing";
import type { RevenueSubscriptionRecord } from "@/lib/types";
import { countZipCheck } from "@/lib/zip-checks";
import { emitEvent } from "./pipeline";
import { COUNTED_EVENTS } from "./types";

/**
 * The app's own events, one small function per thing that happens. Each call site is one line,
 * and what an event is called, how it is keyed and what it may carry is decided here, once.
 *
 * Every function returns at once, never throws, and does nothing unless recording is on
 * (docs/EVENT_PIPELINE.md). An event carries ids and a ZIP code, never a borrower's name,
 * email, phone number or anything they typed.
 */

/** An id that is safe to store and publish. Development sign-ins use the email address as the id: never that. */
function safeId(value: string | undefined | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const id = value.trim();
  return id && id.length <= 200 && !/[@\s]/.test(id) ? id : undefined;
}

function zipOf(value: string | undefined | null): string | undefined {
  return typeof value === "string" && /^\d{5}$/.test(value.trim()) ? value.trim() : undefined;
}

/**
 * A short label (a funnel source, a plan name), or nothing when it is not plainly a label.
 * A long run of digits is left out too: `recordEvent` refuses a payload value that looks like a
 * phone or account number, and one doubtful label must not cost the whole event.
 */
function label(value: string | undefined | null): string | undefined {
  return typeof value === "string" && /^[a-zA-Z][a-zA-Z0-9_.-]{0,39}$/.test(value) && !/\d{7,}/.test(value) ? value : undefined;
}

/** Payload without the keys that have no value. */
function facts(values: Record<string, string | number | boolean | undefined>): Record<string, string | number | boolean> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Record<string, string | number | boolean>;
}

/** A loan officer signed in. */
export function emitLogin(accountId: string): void {
  const userId = safeId(accountId);
  if (!userId) return;
  emitEvent({ type: COUNTED_EVENTS.userLogin, source: "web", userId });
}

/** A borrower lead was created and routed to a loan officer. */
export function emitLeadCreated(lead: { id: string; loId: string; zip?: string; funnelSource?: string }): void {
  const entityId = safeId(lead.id);
  if (!entityId) return;
  emitEvent({
    idempotencyKey: `${COUNTED_EVENTS.leadCreated}:${entityId}`,
    type: COUNTED_EVENTS.leadCreated,
    source: "intake",
    userId: safeId(lead.loId),
    entityType: "lead",
    entityId,
    territoryId: zipOf(lead.zip),
    payload: facts({ funnelSource: label(lead.funnelSource) }),
  });
}

/**
 * A borrower booked a call with a loan officer. The event is about the lead (its entity), once
 * per appointment (its key).
 *
 * Ids never go in the payload: they are random, some contain a long run of digits, and
 * `recordEvent` refuses a payload value that looks like a phone number. They belong in the id
 * fields, which are not screened that way.
 */
export function emitAppointmentBooked(appointment: { id: string; loId: string; leadId: string; zip?: string }): void {
  const appointmentId = safeId(appointment.id);
  if (!appointmentId) return;
  emitEvent({
    idempotencyKey: `${COUNTED_EVENTS.appointmentBooked}:${appointmentId}`,
    type: COUNTED_EVENTS.appointmentBooked,
    source: "calendar",
    userId: safeId(appointment.loId),
    entityType: "lead",
    entityId: safeId(appointment.leadId),
    territoryId: zipOf(appointment.zip),
  });
}

/** The loan stages that the daily rollups count, and the event each one is. */
const STAGE_MILESTONES: Record<string, string> = {
  contacted: COUNTED_EVENTS.leadContacted,
  application: COUNTED_EVENTS.applicationCompleted,
  closed: COUNTED_EVENTS.loanFunded,
};

/**
 * A lead moved to another loan stage, set by the officer or by their CRM.
 *
 * Every move is recorded as `loan.stage.changed`. Reaching "contacted", "application" or
 * "closed" is also recorded as its own counted event, once per lead: a lead moved back and
 * forward again does not count twice.
 */
export function emitStageChange(change: { leadId: string; loId: string; from: string; to: string; zip?: string; via: "officer" | "crm" }): void {
  const entityId = safeId(change.leadId);
  if (!entityId || change.from === change.to) return;
  const common = {
    source: change.via === "crm" ? "crm_sync" : "web",
    userId: safeId(change.loId),
    entityType: "lead",
    entityId,
    territoryId: zipOf(change.zip),
  };
  emitEvent({ ...common, type: "loan.stage.changed", payload: facts({ from: label(change.from), to: label(change.to) }) });
  const milestone = STAGE_MILESTONES[change.to];
  if (milestone) emitEvent({ ...common, idempotencyKey: `${milestone}:${entityId}`, type: milestone });
}

/** A signed-in loan officer sent Cerebro a message. The message itself is never recorded. */
export function emitCerebroPrompt(accountId: string | undefined): void {
  const userId = safeId(accountId);
  if (!userId) return;
  emitEvent({ type: COUNTED_EVENTS.cerebroPrompt, source: "cerebro", userId });
}

/** Someone checked whether a ZIP code is open. */
export function emitTerritoryViewed(zip: string, available: boolean): void {
  const territoryId = zipOf(zip);
  if (!territoryId) return;
  countZipCheck(territoryId, available);
  emitEvent({ type: COUNTED_EVENTS.territoryViewed, source: "web", territoryId, payload: { available } });
}

type PlanStatus = RevenueSubscriptionRecord["status"];

/** What a plan costs per month: its own price when it has one (yearly plans, add-ons), else its tier's. The same rule as src/lib/revenue.ts. */
function monthlyCents(plan: RevenueSubscriptionRecord): number | undefined {
  let cents: number | undefined = plan.monthlyPriceCents;
  if (cents === undefined) {
    try {
      cents = getPricingTier(plan.tier).priceMonthlyCents;
    } catch {
      return undefined;
    }
  }
  return Number.isSafeInteger(cents) ? cents : undefined;
}

/**
 * A plan changed status after a payment event. `before` is the status the plan had (null when
 * it did not exist yet). `transition` names this one change (the Stripe event's id): a plan can
 * be paused for non-payment and become active again, and each of those is its own event, while
 * a retry of the same Stripe event is still recorded once.
 *
 * Only a plan becoming active counts as started, and only an active plan being cancelled counts
 * as cancelled, so a trial that never paid adds nothing to revenue and takes nothing off it.
 * A trial starting or ending is recorded under its own name, which the rollups do not count.
 */
export function emitPlanChange(before: PlanStatus | null, plan: RevenueSubscriptionRecord, transition: string): void {
  const entityId = safeId(plan.id);
  const change = safeId(transition);
  if (!entityId || !change || before === plan.status) return;
  let type: string | null = null;
  if (plan.status === "active") type = COUNTED_EVENTS.subscriptionStarted;
  else if (plan.status === "trialing" && before === null) type = "subscription.trial_started";
  else if (plan.status === "cancelled" && before === "active") type = COUNTED_EVENTS.subscriptionCancelled;
  // Only a plan that was on trial can end its trial. One first seen already cancelled records nothing.
  else if (plan.status === "cancelled" && before === "trialing") type = "subscription.trial_cancelled";
  if (!type) return;
  emitEvent({
    idempotencyKey: `${type}:${entityId}:${change}`,
    type,
    source: "stripe_webhook",
    userId: safeId(plan.ownerLoId),
    entityType: "subscription",
    entityId,
    territoryId: zipOf(plan.claimedZips[0] ?? plan.pendingZip),
    amountCents: monthlyCents(plan),
    payload: facts({ tier: label(plan.tier), addon: label(plan.addon) }),
  });
}
