import { planPaymentsMatchingCharge, type RefundedCharge } from "@/lib/conversions";
import { emitPlanChange } from "@/lib/events/app-events";
import { eventRecordingOn } from "@/lib/events/pipeline";
import { onePlanAtATime, retryStaleWrites, subscriptionRepository } from "@/lib/repositories";
import { generateId } from "@/lib/id";
import { logApiError } from "@/lib/http";
import { PAID_PRICING_TIERS, resolveTierFromStripeIdentifier, type PricingTierId } from "@/lib/pricing";
import { isKnownZip } from "@/lib/zip-known";
import { isValidZip, normalizeZip } from "@/lib/territory";
import { stripePlan } from "@/lib/stripe-plans";
import { scheduleZipLockHook } from "@/lib/zip-scarcity";
import { scheduleCerebroOnboarding } from "@/lib/cerebro-onboarding";
import type { RevenueSubscriptionRecord } from "@/lib/types";
import { optionalText, requiredText } from "@/lib/validation";

/**
 * Shared core of fulfillment-event processing, used by two front doors:
 *  - /api/webhooks/fulfill — payload forwarded by a trusted internal caller
 *    (an AWS Lambda, or any future forwarder), authenticated via
 *    LAMBDA_FULFILLMENT_SECRET. Kept byte-for-byte compatible with its
 *    original contract/tests.
 *  - /api/webhooks/stripe — Stripe events verified directly against
 *    STRIPE_WEBHOOK_SECRET (see src/lib/stripe-webhook.ts), mapped into this
 *    same payload shape.
 *
 * This module never talks to Stripe itself — callers hand it already-trusted
 * (verified signature, or verified internal secret) event data.
 */

export const SUPPORTED_EVENT_TYPES = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;
export type FulfillmentEventType = (typeof SUPPORTED_EVENT_TYPES)[number];

export function isSupportedEventType(value: unknown): value is FulfillmentEventType {
  return typeof value === "string" && SUPPORTED_EVENT_TYPES.includes(value as FulfillmentEventType);
}

/** Stripe checkout.session.completed's own payment_status field. */
const PAYMENT_STATUSES = ["paid", "unpaid", "no_payment_required"] as const;
type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return typeof value === "string" && PAYMENT_STATUSES.includes(value as PaymentStatus);
}

/** Stripe subscription.status values this app cares about. */
const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "incomplete",
  "incomplete_expired",
  "paused",
] as const;
type StripeSubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

function isStripeSubscriptionStatus(value: unknown): value is StripeSubscriptionStatus {
  return typeof value === "string" && SUBSCRIPTION_STATUSES.includes(value as StripeSubscriptionStatus);
}

/**
 * Maps a Stripe subscription.status to this app's own status field.
 * past_due still holds an active entitlement (Stripe keeps retrying the card) — only a
 * terminal state downgrades to cancelled. `incomplete` never reaches here: a plan whose
 * first payment has not gone through is not paid, so its event is skipped (see below).
 */
function mapSubscriptionStatus(status: StripeSubscriptionStatus): RevenueSubscriptionRecord["status"] {
  if (status === "trialing") return "trialing";
  if (status === "active" || status === "past_due") return "active";
  return "cancelled";
}

export interface FulfillmentPayload {
  userId?: unknown;
  customerEmail?: unknown;
  stripeCustomerId?: unknown;
  /** The Stripe subscription id (session.subscription / subscription.id) — the actual lookup key, not stripeCustomerId. */
  stripeSubscriptionId?: unknown;
  priceId?: unknown;
  productId?: unknown;
  /**
   * A tier already known from Stripe metadata (session.metadata.ypnus_tier or
   * subscription.metadata.ypnus_tier — every current live Payment Link sets
   * this), checked before falling back to priceId/productId resolution.
   */
  tier?: unknown;
  /** What the subscription's current Stripe price costs per month, in cents (a yearly price divided by 12). */
  priceMonthlyCents?: unknown;
  /** A plan from src/lib/stripe-plans.ts (Pro yearly, extra ZIP code add-on), when recognised. */
  plan?: unknown;
  /**
   * The ZIP territory the borrower reserved before checkout (forwarded from Stripe
   * checkout session metadata by the Lambda). Only ever locked on checkout.session.completed —
   * see `saveRevenueSubscriptionWithZipClaim`.
   */
  zip?: unknown;
  eventType?: unknown;
  /** Required only for checkout.session.completed — Stripe's own payment_status on the session object. */
  paymentStatus?: unknown;
  /** Required only for customer.subscription.created/updated — Stripe's own subscription.status. */
  subscriptionStatus?: unknown;
  /** Unix seconds — the Stripe event's own `created`, forwarded so an out-of-order/older event never overwrites newer state. */
  eventCreatedAt?: unknown;
  /** Optional Stripe event id — guards an exact-duplicate redelivery from reapplying. */
  eventId?: unknown;
  /** Prepaid term in years (one-time "5-year" checkout). Sets expiresAt; the ZIP code locks at payment. */
  termYears?: unknown;
  /** PaymentIntent of a one-time prepaid checkout, kept so a refund can release the ZIP code. */
  paymentIntentId?: unknown;
}

export type FulfillmentResult =
  | { ok: true; applied: false; reason: string }
  | {
      ok: true;
      applied: true;
      created: boolean;
      subscriptionId: string;
      tier?: PricingTierId;
      status: RevenueSubscriptionRecord["status"];
      zipClaimed?: boolean;
      zipConflict?: boolean;
    }
  | { ok: false; error: string; code: string };

/** True when `eventId` is the event already applied to `existing` (an exact redelivery). */
function isDuplicateEvent(existing: RevenueSubscriptionRecord | null, eventId: string | undefined): boolean {
  return Boolean(existing && eventId && existing.lastStripeEventId === eventId);
}

/** True when `eventCreatedAt` is older than the last event applied to `existing` (it arrived out of order). */
function isOlderThanApplied(existing: RevenueSubscriptionRecord | null, eventCreatedAt: number): boolean {
  return Boolean(
    existing && typeof existing.lastStripeEventCreatedAt === "number" && eventCreatedAt < existing.lastStripeEventCreatedAt,
  );
}

function resolveTier(
  tierRaw: unknown,
  priceId: string | undefined,
  productId: string | undefined,
  planRaw?: unknown,
): PricingTierId | null {
  const plan = stripePlan(planRaw);
  if (plan) return plan.tier;
  const candidate = optionalText(tierRaw, 40);
  if (candidate && PAID_PRICING_TIERS.some((tier) => tier.id === candidate)) {
    return candidate as PricingTierId;
  }
  return resolveTierFromStripeIdentifier(priceId, productId);
}

/** Marks a record with what a recognised plan sells: an add-on flag and its monthly-equivalent price. */
function withPlan(record: RevenueSubscriptionRecord, planRaw: unknown): RevenueSubscriptionRecord {
  const plan = stripePlan(planRaw);
  if (!plan) return record;
  return { ...record, addon: plan.addon, monthlyPriceCents: plan.monthlyPriceCents };
}

/** An add-on grants no plan of its own, so it reports no tier (callers then leave the officer's plan alone). */
function reportedTier(record: RevenueSubscriptionRecord): PricingTierId | undefined {
  return record.addon ? undefined : record.tier;
}

/**
 * Applies one already-trusted fulfillment event to the local revenue-subscription
 * ledger. Returns a structured result rather than an HTTP response so both front
 * doors (internal-secret and direct-Stripe) can map it to their own response shape.
 *
 * Events for one Stripe subscription are decided one at a time, and each write names the copy
 * of the plan it was decided from, so two events arriving together (checkout and
 * subscription-created, or a first paid invoice and a status update) can neither make two plans
 * nor overwrite each other's ZIP code changes. See @/lib/repositories/plan-lock.
 */
export function applyFulfillmentEvent(payload: FulfillmentPayload): Promise<FulfillmentResult> {
  const planKey = typeof payload.stripeSubscriptionId === "string" ? payload.stripeSubscriptionId.trim() : null;
  // Names this one status change, so a plan that is paused and later active again records both.
  const transition = typeof payload.eventId === "string" && payload.eventId.trim() ? payload.eventId.trim() : `t${String(payload.eventCreatedAt)}`;
  const observe = planObserver(transition);
  return onePlanAtATime(planKey, () => retryStaleWrites(() => applyFulfillmentEventOnce(payload, observe)));
}

/**
 * Told about a plan's change by the payment logic, right after the save that made it: the
 * status the plan had in the read that save was decided from, and the plan as the save
 * returned it. So the event describes exactly the change that was written, with no extra read.
 */
type PlanObserver = (before: RevenueSubscriptionRecord["status"] | null, saved: RevenueSubscriptionRecord) => void;

/** Undefined with event recording off (the default): the payment logic then runs as it always did. */
function planObserver(transition: string): PlanObserver | undefined {
  if (!eventRecordingOn()) return undefined;
  return (before, saved) => {
    try {
      emitPlanChange(before, saved, transition);
    } catch {
      // The payment has been applied; its event is best effort.
    }
  };
}

async function applyFulfillmentEventOnce(payload: FulfillmentPayload, observe?: PlanObserver): Promise<FulfillmentResult> {
  // Every read and write of the subscription goes through the repository, so the same code runs
  // on the data file and on PostgreSQL (see @/lib/repositories).
  const subscriptions = subscriptionRepository();
  const stripeCustomerId = requiredText(payload.stripeCustomerId, 200);
  const stripeSubscriptionId = requiredText(payload.stripeSubscriptionId, 200);
  const eventCreatedAt =
    typeof payload.eventCreatedAt === "number" && Number.isFinite(payload.eventCreatedAt)
      ? payload.eventCreatedAt
      : null;
  if (!stripeCustomerId || !stripeSubscriptionId || eventCreatedAt === null || !isSupportedEventType(payload.eventType)) {
    return {
      ok: false,
      error:
        "stripeCustomerId, stripeSubscriptionId, a numeric eventCreatedAt, and a supported eventType are required.",
      code: "INVALID_FULFILLMENT_PAYLOAD",
    };
  }
  const eventType = payload.eventType;
  const eventId = optionalText(payload.eventId, 200);

  const existing = await subscriptions.findByStripeSubscriptionId(stripeSubscriptionId);
  // A checkout that arrives after a newer event for the same plan is not thrown away: it is the
  // only event that carries the buyer's chosen ZIP code and email, so it is merged in without
  // touching the newer status or tier (see the checkout branch). Every other older event is skipped.
  const lateCheckout = eventType === "checkout.session.completed" && isOlderThanApplied(existing, eventCreatedAt);
  if (isDuplicateEvent(existing, eventId) || (isOlderThanApplied(existing, eventCreatedAt) && !lateCheckout)) {
    return {
      ok: true,
      applied: false,
      reason: "Stale or already-applied event — a newer or identical event already updated this subscription.",
    };
  }

  if (eventType === "customer.subscription.deleted") {
    if (!existing) {
      return { ok: true, applied: false, reason: "No subscription found for that stripeSubscriptionId." };
    }
    const cancelled: RevenueSubscriptionRecord = {
      ...existing,
      status: "cancelled",
      lastStripeEventId: eventId,
      lastStripeEventCreatedAt: eventCreatedAt,
    };
    // The save stands on its own line: inside `observe?.(...)` it would not run at all when
    // there is no observer, because the arguments of a skipped optional call are never evaluated.
    const stored = await subscriptions.save(cancelled, { expected: existing });
    observe?.(existing.status, stored);
    // Data written before one plan per Stripe subscription was enforced can hold a second copy;
    // a copy left active would keep its ZIP code locked after the cancellation.
    const duplicates = (await subscriptions.list()).filter(
      (record) => record.stripeSubscriptionId === stripeSubscriptionId && record.id !== existing.id && record.status !== "cancelled",
    );
    for (const duplicate of duplicates) {
      await subscriptions.save(
        { ...duplicate, status: "cancelled", lastStripeEventId: eventId, lastStripeEventCreatedAt: eventCreatedAt },
        { expected: duplicate },
      );
    }
    return { ok: true, applied: true, created: false, subscriptionId: cancelled.id, status: cancelled.status };
  }

  if (eventType === "customer.subscription.created" || eventType === "customer.subscription.updated") {
    if (!isStripeSubscriptionStatus(payload.subscriptionStatus)) {
      return {
        ok: false,
        error: "subscriptionStatus (a Stripe subscription status) is required for customer.subscription.created/updated.",
        code: "INVALID_FULFILLMENT_PAYLOAD",
      };
    }
    // `incomplete`: the first payment has not gone through yet (Stripe never moves a plan back
    // into this state). It grants no access and creates no plan; the paid checkout, or the update
    // to `active` once the payment clears, provisions it. If it never clears, Stripe sends
    // `incomplete_expired`, which maps to cancelled.
    if (payload.subscriptionStatus === "incomplete") {
      return {
        ok: true,
        applied: false,
        reason: "Subscription is incomplete (first payment not confirmed) — no paid access until it is.",
      };
    }
    const priceId = optionalText(payload.priceId, 200);
    const productId = optionalText(payload.productId, 200);
    const tier = resolveTier(payload.tier, priceId, productId, payload.plan);
    if (!tier) {
      return {
        ok: false,
        error: "Could not resolve a tier from metadata.ypnus_tier or priceId/productId.",
        code: "UNRECOGNIZED_STRIPE_PRICE",
      };
    }
    const status = mapSubscriptionStatus(payload.subscriptionStatus);
    const now = new Date().toISOString();
    const customerEmail = optionalText(payload.customerEmail, 320);
    const userId = optionalText(payload.userId, 200);
    const priceMonthlyCents =
      Number.isInteger(payload.priceMonthlyCents) && Number(payload.priceMonthlyCents) > 0 ? Number(payload.priceMonthlyCents) : undefined;
    const record: RevenueSubscriptionRecord = existing
      ? {
          ...existing,
          tier,
          // Stripe's current price wins. Without it, a named plan's own price (e.g. the intro) must
          // not outlive a switch to another tier.
          monthlyPriceCents: priceMonthlyCents ?? (tier === existing.tier ? existing.monthlyPriceCents : undefined),
          status,
          stripeCustomerId,
          ownerEmail: customerEmail ?? existing.ownerEmail,
          ownerLoId: userId ?? existing.ownerLoId,
          lastStripeEventId: eventId,
          lastStripeEventCreatedAt: eventCreatedAt,
        }
      : {
          id: generateId("sub"),
          createdAt: now,
          startedAt: now,
          tier,
          status,
          source: "stripe_webhook",
          stripeCustomerId,
          stripeSubscriptionId,
          ownerEmail: customerEmail,
          ownerLoId: userId,
          claimedZips: [],
          ...(priceMonthlyCents ? { monthlyPriceCents: priceMonthlyCents } : {}),
          lastStripeEventId: eventId,
          lastStripeEventCreatedAt: eventCreatedAt,
        };
    const planned = await subscriptions.save(withPlan(record, payload.plan), { expected: existing });
    observe?.(existing?.status ?? null, planned);
    return { ok: true, applied: true, created: !existing, subscriptionId: planned.id, tier: reportedTier(planned), status: planned.status };
  }

  // checkout.session.completed — Stripe can deliver this before payment actually clears for
  // delayed payment methods (payment_status: "unpaid"); only "paid" or "no_payment_required"
  // (e.g. a $0 trial) may activate. A later async success arrives as its own event.
  if (!isPaymentStatus(payload.paymentStatus)) {
    return {
      ok: false,
      error: "paymentStatus (paid, unpaid, or no_payment_required) is required for checkout.session.completed.",
      code: "INVALID_FULFILLMENT_PAYLOAD",
    };
  }
  if (payload.paymentStatus === "unpaid") {
    return {
      ok: true,
      applied: false,
      reason: "Checkout payment is not yet confirmed (payment_status=unpaid) — waiting for the async success event.",
    };
  }

  const priceId = optionalText(payload.priceId, 200);
  const productId = optionalText(payload.productId, 200);
  const tier = resolveTier(payload.tier, priceId, productId, payload.plan);
  if (!tier) {
    return {
      ok: false,
      error: "Could not resolve a tier from metadata.ypnus_tier or priceId/productId.",
      code: "UNRECOGNIZED_STRIPE_PRICE",
    };
  }

  const customerEmail = optionalText(payload.customerEmail, 320);
  const userId = optionalText(payload.userId, 200);
  const now = new Date().toISOString();
  const requestedZip = normalizeZip(payload.zip);
  // Only a real U.S. ZIP code is ever locked; a checkout carrying anything else (00000, a typo) is
  // fulfilled as a paid plan without a ZIP code, which can lock one later.
  const zipToClaim = isValidZip(requestedZip) && isKnownZip(requestedZip) ? requestedZip : null;

  // A trial checkout ($0 today, payment_status "no_payment_required") never locks a ZIP code:
  // valuable territories must not be held for free. The chosen ZIP code is remembered as
  // pendingZip and locked by the first paid invoice (lockZipOnPaidInvoice). A checkout that
  // charged today ("pay now", payment_status "paid") locks it immediately.
  const isTrialCheckout = payload.paymentStatus === "no_payment_required";
  const termYears = typeof payload.termYears === "number" && payload.termYears > 0 && payload.termYears <= 10 ? payload.termYears : undefined;
  const expiresAt = termYears
    ? new Date(new Date(eventCreatedAt * 1000).setUTCFullYear(new Date(eventCreatedAt * 1000).getUTCFullYear() + termYears)).toISOString()
    : existing?.expiresAt;
  const stripePaymentIntentId = optionalText(payload.paymentIntentId, 200) ?? existing?.stripePaymentIntentId;
  const status: RevenueSubscriptionRecord["status"] = isTrialCheckout ? "trialing" : "active";
  const pendingZip = isTrialCheckout ? (zipToClaim ?? existing?.pendingZip) : undefined;

  if (lateCheckout && existing) {
    return mergeLateCheckout(existing, {
      customerEmail,
      userId,
      zipToClaim,
      isTrialCheckout,
      expiresAt: termYears ? expiresAt : undefined,
      paymentIntentId: optionalText(payload.paymentIntentId, 200),
      now,
      observe,
    });
  }

  const record: RevenueSubscriptionRecord = existing
    ? {
        ...existing,
        tier,
        status,
        stripeCustomerId,
        ownerEmail: customerEmail ?? existing.ownerEmail,
        ownerLoId: userId ?? existing.ownerLoId,
        pendingZip,
        expiresAt,
        stripePaymentIntentId,
        lastStripeEventId: eventId,
        lastStripeEventCreatedAt: eventCreatedAt,
      }
    : {
        id: generateId("sub"),
        createdAt: now,
        startedAt: now,
        tier,
        status,
        source: "stripe_webhook",
        stripeCustomerId,
        stripeSubscriptionId,
        ownerEmail: customerEmail,
        ownerLoId: userId,
        claimedZips: [],
        pendingZip,
        expiresAt,
        stripePaymentIntentId,
        lastStripeEventId: eventId,
        lastStripeEventCreatedAt: eventCreatedAt,
      };
  const { record: saved, zipClaimed, zipConflict, zipNewlyLocked } = await subscriptions.saveWithZipClaim(
    withPlan(record, payload.plan),
    isTrialCheckout ? null : zipToClaim,
    { expected: existing },
  );
  observe?.(existing?.status ?? null, saved);
  // Only a ZIP code that truly went from open to locked logs the neighbor alert (async, never blocks
  // this webhook). A same-customer transfer or replacement is not new scarcity.
  if (zipNewlyLocked && zipToClaim) {
    scheduleZipLockHook(zipToClaim, saved.id, "checkout");
    // Fire-and-forget: welcome email + first weekly marketing drafts. Never throws.
    void scheduleCerebroOnboarding(saved.ownerLoId ?? userId ?? undefined, zipToClaim);
  }
  if (zipConflict && zipToClaim) {
    // Paid, but another officer locked this ZIP code first. Flag it so the dashboard asks
    // the officer to pick an open one (see @/lib/zip-availability claimReplacementZip).
    await subscriptions.saveWithZipClaim({ ...saved, zipLockConflict: { zip: zipToClaim, at: now } }, null);
  } else if (zipClaimed && saved.zipLockConflict) {
    await subscriptions.saveWithZipClaim({ ...saved, zipLockConflict: undefined }, null);
  }
  if (zipConflict) {
    logApiError(
      "fulfillment",
      new Error(`ZIP code ${zipToClaim} was already claimed by another active subscription — left unclaimed for subscription ${record.id}.`),
    );
  }

  return {
    ok: true,
    applied: true,
    created: !existing,
    subscriptionId: saved.id,
    tier: reportedTier(saved),
    status: saved.status,
    zipClaimed,
    zipConflict,
  };
}

interface LateCheckout {
  customerEmail?: string;
  userId?: string;
  zipToClaim: string | null;
  isTrialCheckout: boolean;
  expiresAt?: string;
  paymentIntentId?: string;
  now: string;
  observe?: PlanObserver;
}

/**
 * A checkout.session.completed that arrived after a newer event for the same plan (Stripe does
 * not promise delivery order). Newer events already decided the plan's status and tier, so those
 * are kept. Only what the checkout alone knows is added, and only where it is missing: the buyer's
 * email and user, the payment reference, a prepaid term, and the ZIP code. A cancelled plan gets
 * nothing. A paid checkout locks its ZIP code (the checkout itself confirms the payment); a trial
 * checkout only remembers it as pending, so it still locks at the first real payment.
 */
async function mergeLateCheckout(existing: RevenueSubscriptionRecord, late: LateCheckout): Promise<FulfillmentResult> {
  if (existing.status === "cancelled") {
    return { ok: true, applied: false, reason: "Late checkout for a cancelled plan — nothing to add." };
  }
  const subscriptions = subscriptionRepository();
  const holdsZip = existing.claimedZips.length > 0;
  const lockNow = !late.isTrialCheckout && !holdsZip ? late.zipToClaim : null;
  const pendingZip = late.isTrialCheckout && !holdsZip ? (existing.pendingZip ?? late.zipToClaim ?? undefined) : existing.pendingZip;
  const merged: RevenueSubscriptionRecord = {
    ...existing,
    ownerEmail: existing.ownerEmail ?? late.customerEmail,
    ownerLoId: existing.ownerLoId ?? late.userId,
    stripePaymentIntentId: existing.stripePaymentIntentId ?? late.paymentIntentId,
    expiresAt: existing.expiresAt ?? late.expiresAt,
    pendingZip,
  };
  const { record: saved, zipClaimed, zipConflict, zipNewlyLocked } = await subscriptions.saveWithZipClaim(merged, lockNow, { expected: existing });
  late.observe?.(existing.status, saved);
  if (zipNewlyLocked && lockNow) {
    scheduleZipLockHook(lockNow, saved.id, "checkout");
    void scheduleCerebroOnboarding(saved.ownerLoId ?? late.userId ?? undefined, lockNow);
  }
  if (zipConflict && lockNow) {
    await subscriptions.saveWithZipClaim({ ...saved, zipLockConflict: { zip: lockNow, at: late.now } }, null);
    logApiError(
      "fulfillment",
      new Error(`ZIP code ${lockNow} was already claimed by another active subscription — left unclaimed for subscription ${saved.id}.`),
    );
  }
  return {
    ok: true,
    applied: true,
    created: false,
    subscriptionId: saved.id,
    tier: reportedTier(saved),
    status: saved.status,
    zipClaimed,
    zipConflict,
  };
}

export interface PaidInvoiceLockResult {
  applied: boolean;
  reason?: string;
  zip?: string;
  zipClaimed?: boolean;
  zipConflict?: boolean;
}

/**
 * Locks a trial subscription's chosen ZIP code once its first real payment lands
 * (invoice.paid with amount_paid > 0). Until then the ZIP code stays open: if another
 * loan officer pays for it first, they get it and this record is flagged zipLockConflict.
 * Idempotent: a repeat delivery after the lock is a no-op.
 */
export function lockZipOnPaidInvoice(input: PaidInvoiceInput): Promise<PaidInvoiceLockResult> {
  // A trial's first real payment is what makes the plan active.
  const observe = planObserver("first_payment");
  return onePlanAtATime(input.stripeSubscriptionId, () => retryStaleWrites(() => lockZipOnPaidInvoiceOnce(input, observe)));
}

/** What the route knows about a paid invoice. `paymentRef` is the PaymentIntent (pi_…) or charge (ch_…) that paid it, when the event carries one. */
export interface PaidInvoiceInput {
  stripeSubscriptionId: string | undefined;
  amountPaidCents: number;
  invoiceStatus: string | null | undefined;
  paymentRef?: string;
  billingReason?: string | null;
}

async function lockZipOnPaidInvoiceOnce(input: PaidInvoiceInput, observe?: PlanObserver): Promise<PaidInvoiceLockResult> {
  if (input.invoiceStatus !== "paid") return { applied: false, reason: "Invoice is not paid." };
  if (!(input.amountPaidCents > 0)) return { applied: false, reason: "$0 invoice (trial) does not lock a ZIP code." };
  if (!input.stripeSubscriptionId) return { applied: false, reason: "Invoice has no subscription." };
  const subscriptions = subscriptionRepository();
  const existing = await subscriptions.findByStripeSubscriptionId(input.stripeSubscriptionId);
  if (!existing) return { applied: false, reason: "No subscription found for that invoice." };
  if (existing.status === "cancelled") return { applied: false, reason: "Subscription is cancelled." };
  const zip = existing.pendingZip;
  // The payment behind a monthly plan's FIRST real payment is remembered, so a full refund of
  // exactly that payment can cancel the plan and release the ZIP code (cancelPlanOnFullRefund).
  // A trial's first payment is its pending ZIP code's lock; otherwise only the creating invoice counts.
  // A renewal never overwrites it.
  const isFirstPayment = Boolean(zip) || input.billingReason === "subscription_create";
  const paymentRef = input.paymentRef?.trim();
  const withRef: RevenueSubscriptionRecord =
    paymentRef && isFirstPayment && !existing.stripePaymentIntentId ? { ...existing, stripePaymentIntentId: paymentRef } : existing;
  if (!zip) {
    if (withRef !== existing) await subscriptions.save(withRef, { expected: existing });
    return { applied: false, reason: "No pending ZIP code to lock." };
  }

  const paid: RevenueSubscriptionRecord = { ...withRef, status: "active", pendingZip: undefined, zipLockConflict: undefined };
  const { record: saved, zipClaimed, zipConflict, zipNewlyLocked } = await subscriptions.saveWithZipClaim(paid, zip, { expected: existing });
  observe?.(existing.status, saved);
  if (zipNewlyLocked) {
    scheduleZipLockHook(zip, existing.id, "first_payment");
    // Fire-and-forget: welcome email + first weekly marketing drafts. Never throws.
    void scheduleCerebroOnboarding(existing.ownerLoId, zip);
  }
  if (zipConflict) {
    await subscriptions.saveWithZipClaim({ ...saved, zipLockConflict: { zip, at: new Date().toISOString() } }, null);
    logApiError(
      "fulfillment",
      new Error(`First payment for subscription ${existing.id} arrived, but ZIP code ${zip} was already locked by another paid subscription.`),
    );
  }
  return { applied: true, zip, zipClaimed, zipConflict };
}


export interface PlanRefund {
  /** The charge (ch_…) and PaymentIntent (pi_…) of the refunded payment. */
  chargeId?: string;
  paymentIntentId?: string;
  /** Stripe's own flag: true only when the whole charge has been refunded. */
  fullyRefunded: boolean;
  /** The refunded charge itself, to find its plan when no payment id was stored. */
  charge?: RefundedCharge;
  eventId: string;
  eventCreatedAt: number;
}

export type PlanRefundResult =
  | { applied: true; stripeSubscriptionId: string; zips: string[] }
  | {
      applied: false;
      reason: string;
      /** The refunded plan, when it was already cancelled here (a repeat delivery). */
      cancelledSubscriptionId?: string;
      /** A paying customer was refunded but the plan to cancel is not certain: a person has to look. */
      needsOwner?: boolean;
    };

const isRecurring = (record: RevenueSubscriptionRecord) => Boolean(record.stripeSubscriptionId) && !record.stripeSubscriptionId!.startsWith("prepaid_");

/**
 * A full refund of any payment for a monthly or yearly plan cancels that plan and releases its ZIP
 * code (owner, Dec 29 2026: "if somebody gets refunded ... it's automatically canceled").
 * Refunding only part of a payment changes nothing. The plan is found by its stored payment id, else
 * by the recorded payment the charge belongs to (planPaymentsMatchingCharge). Nothing is guessed: when
 * no single plan fits, or the payment was the difference for a plan change, nothing is cancelled and
 * `needsOwner` is set. The cancel is the same single save the `customer.subscription.deleted` event
 * makes, so a repeat of the same refund is a no-op here.
 * One-time prepaid plans are not handled here: they release through their own `prepaid_<pi>` record.
 */
export async function cancelPlanOnFullRefund(refund: PlanRefund): Promise<PlanRefundResult> {
  if (!refund.fullyRefunded) return { applied: false, reason: "Partial refund: the plan and its ZIP code stay." };
  const refs = [refund.paymentIntentId, refund.chargeId].filter((value): value is string => Boolean(value?.trim()));
  const plans = (await subscriptionRepository().list()).filter(isRecurring);
  let match = plans.find((record) => Boolean(record.stripePaymentIntentId) && refs.includes(record.stripePaymentIntentId!));
  if (!match && refund.charge) {
    const payments = planPaymentsMatchingCharge(refund.charge);
    const paidPlans = new Set(payments.map((payment) => payment.stripeSubscriptionId));
    if (paidPlans.size === 1 && !payments.some((payment) => payment.billingReason === "subscription_update")) {
      match = plans.find((record) => paidPlans.has(record.stripeSubscriptionId!));
    }
  }
  if (!match) {
    const customerId = refund.charge?.customerId;
    const hasLivePlan = Boolean(customerId) && plans.some((record) => record.stripeCustomerId === customerId && record.status !== "cancelled");
    return { applied: false, reason: "No single plan matches this refund.", ...(hasLivePlan ? { needsOwner: true } : {}) };
  }
  const planId = match.stripeSubscriptionId!;
  if (match.status === "cancelled") return { applied: false, reason: "Plan is already cancelled.", cancelledSubscriptionId: planId };
  const result = await applyFulfillmentEvent({
    stripeCustomerId: match.stripeCustomerId,
    stripeSubscriptionId: planId,
    eventType: "customer.subscription.deleted",
    eventCreatedAt: refund.eventCreatedAt,
    eventId: refund.eventId,
  });
  if (!result.ok) return { applied: false, reason: result.error, needsOwner: true };
  if (!result.applied) return { applied: false, reason: result.reason, needsOwner: true };
  return { applied: true, stripeSubscriptionId: planId, zips: [...match.claimedZips] };
}
