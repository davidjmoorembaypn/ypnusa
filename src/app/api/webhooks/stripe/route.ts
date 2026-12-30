import { idOf, paymentRefOf, recordInvoicePaid, type InvoiceLike } from "@/lib/conversions";
import { normalizeEmail, upsertAccount } from "@/lib/accounts";
import { copyAdClickToStripe, recordCheckoutConversion, recordTrialFirstPayment } from "@/lib/ad-conversions";
import { ensureOfficerForAccount } from "@/lib/crm";
import { applyFulfillmentEvent, cancelPlanOnFullRefund, lockZipOnPaidInvoice } from "@/lib/fulfillment";
import { jsonError, jsonOk, logApiError } from "@/lib/http";
import { sendServerFunnelEvent } from "@/lib/funnel-server";
import { mapStripeEventToFulfillmentPayload, verifyStripeWebhookEvent } from "@/lib/stripe-webhook";
import { notifyPaymentFailed } from "@/lib/cerebro-payment-failed";
import type Stripe from "stripe";
import { cancelStripeSubscription } from "@/lib/stripe-cancel";
import { notifyOwnerOfRefund } from "@/lib/refund-notice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Direct Stripe → this app webhook. Verifies Stripe's own signature against
 * STRIPE_WEBHOOK_SECRET (no Lambda or other forwarder in the path) and applies
 * the event through the same @/lib/fulfillment core /api/webhooks/fulfill uses.
 *
 * This is ADDITIVE: it mirrors events into this app's own revenue-subscription
 * ledger (src/lib/territory.ts already folds active/trialing subscriptions into
 * ZIP-claim checks) alongside — not instead of — WordPress's existing Stripe
 * webhook, which remains the live production entitlement system until that's
 * explicitly decided otherwise. Nothing here disables or replaces it.
 *
 * Acks with 200 once the signature verifies, even for an event type this app
 * ignores or a business-logic rejection (e.g. unrecognized price) — those will
 * never succeed on retry. An unexpected internal failure (e.g. the store could
 * not be written) returns 500 instead, so Stripe redelivers the event rather
 * than the fulfillment being silently lost. Redelivery is safe: applying the
 * same event twice is a no-op (see isStaleOrDuplicateEvent in fulfillment.ts).
 */
export async function POST(request: Request) {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch (error) {
    logApiError("/api/webhooks/stripe", error);
    return jsonError("Could not read request body.", 400, "INVALID_BODY");
  }

  let event;
  try {
    event = verifyStripeWebhookEvent(rawBody, request.headers.get("stripe-signature"));
  } catch (error) {
    logApiError("/api/webhooks/stripe", error);
    return jsonError("Signature verification failed.", 400, "INVALID_SIGNATURE");
  }

  try {
    if (event.type === "invoice.paid") {
      const invoice = event.data.object as InvoiceLike;
      // The first real payment is what locks a trial's ZIP code (never the $0 trial checkout).
      const lock = await lockZipOnPaidInvoice({
        stripeSubscriptionId: idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription),
        amountPaidCents: typeof invoice.amount_paid === "number" ? invoice.amount_paid : 0,
        invoiceStatus: invoice.status,
        paymentRef: paymentRefOf(invoice),
        billingReason: invoice.billing_reason,
      });
      const outcome = recordInvoicePaid(event);
      if (outcome.recorded) recordTrialFirstPayment(invoice);
      if (outcome.recorded && outcome.firstForCustomer) {
        await sendServerFunnelEvent(
          "first_payment_succeeded",
          { source: "stripe", billing_reason: invoice.billing_reason ?? undefined },
          idOf(invoice.customer as string | { id: string } | null) ?? invoice.id ?? event.id,
        );
      }
      return jsonOk({ applied: outcome.recorded, reason: outcome.reason, zipLock: lock });
    }

    if (event.type === "invoice.payment_failed") {
      const invoice = event.data.object as InvoiceLike;
      const stripeSubscriptionId =
        idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription);
      // Fire-and-forget — never throws, never retried (ack 200 always).
      void notifyPaymentFailed(stripeSubscriptionId, invoice.hosted_invoice_url ?? undefined);
      return jsonOk({ applied: true, event: "invoice.payment_failed" });
    }

    let refundNeedsOwner: { customerId: string; reason: string } | undefined;
    if (event.type === "charge.refunded") {
      // A full refund of any monthly or yearly plan payment cancels the plan and releases its ZIP code.
      // (A refund of a one-time prepaid plan falls through to the prepaid path below.)
      const charge = event.data.object as Stripe.Charge;
      const customerId = idOf(charge.customer as string | { id: string } | null);
      const released = await cancelPlanOnFullRefund({
        chargeId: charge.id,
        paymentIntentId: idOf(charge.payment_intent as string | { id: string } | null),
        fullyRefunded: charge.refunded === true,
        charge: { customerId, amountCents: charge.amount, currency: charge.currency, chargedAt: charge.created },
        eventId: event.id,
        eventCreatedAt: event.created,
      });
      const planId = released.applied ? released.stripeSubscriptionId : released.cancelledSubscriptionId;
      if (planId) {
        // The plan is cancelled and its ZIP code free here; stop the billing at Stripe too.
        const stripe = await cancelStripeSubscription(planId);
        if (!stripe.cancelled) {
          logApiError(
            "/api/webhooks/stripe refund",
            new Error(`Refunded plan ${planId} was cancelled and its ZIP code released here, but NOT at Stripe (${stripe.reason}). Cancel it in the Stripe Dashboard.`),
          );
          // Once per refund: a repeat delivery finds the plan already cancelled here.
          if (released.applied) await notifyOwnerOfRefund({ kind: "still_billing", stripePath: `subscriptions/${planId}`, reason: stripe.reason });
          // Stripe was only busy: let it deliver this refund again, and the cancel is tried again.
          if (stripe.retry) return jsonError("Could not cancel the refunded plan at Stripe yet.", 500, "STRIPE_CANCEL_FAILED");
        }
        return jsonOk({
          applied: released.applied,
          event: "charge.refunded",
          released: released.applied ? released.zips : [],
          stripeCancelled: stripe.cancelled,
        });
      }
      if (!released.applied && released.needsOwner && customerId) refundNeedsOwner = { customerId, reason: released.reason };
    }

    const payload = mapStripeEventToFulfillmentPayload(event);
    if (!payload) {
      return jsonOk({ applied: false, reason: `Event type ${event.type} is not acted on.` });
    }

    const result = await applyFulfillmentEvent(payload);
    if (refundNeedsOwner && !(result.ok && result.applied)) {
      logApiError("/api/webhooks/stripe refund", new Error(`Refund for ${refundNeedsOwner.customerId} matched no plan: ${refundNeedsOwner.reason}`));
      await notifyOwnerOfRefund({ kind: "plan_not_found", stripePath: `customers/${refundNeedsOwner.customerId}`, reason: refundNeedsOwner.reason });
    }
    if (!result.ok) {
      // A business-logic rejection (bad payload shape, unrecognized price) is
      // logged for follow-up but still acked 200 — Stripe would otherwise
      // retry a request that will never succeed.
      logApiError("/api/webhooks/stripe", new Error(`${result.code}: ${result.error}`));
      return jsonOk({ applied: false, reason: result.error });
    }
    // Google Ads bookkeeping (off until its ids are set). It never throws, and it runs on a repeat
    // delivery too, so a record missed the first time is filled in.
    const adSession = event.type === "checkout.session.completed" ? (event.data.object as Stripe.Checkout.Session) : null;
    if (!result.applied) {
      if (adSession) recordCheckoutConversion(adSession);
      return jsonOk({ applied: false, reason: result.reason });
    }
    // Provision the sign-in account for whoever paid, so they can sign in with the same
    // email right away (replaces WordPress user creation on checkout).
    const paidEmail = normalizeEmail(payload.customerEmail);
    if (paidEmail) {
      const account = upsertAccount({ email: paidEmail, source: "stripe_checkout" });
      // Give the paying MLO an officer record keyed by their account id (= session sub), so leads
      // routed to their ZIP show up in their dashboard. Best-effort: the payment is already applied.
      try {
        ensureOfficerForAccount(
          account,
          result.tier && result.status ? { tier: result.tier, status: result.status } : undefined,
        );
      } catch (error) {
        logApiError("/api/webhooks/stripe ensureOfficerForAccount", error);
      }
    }
    // After the account exists: a $0 trial is counted under its account id.
    if (adSession) {
      const conversion = recordCheckoutConversion(adSession);
      if (conversion?.click) await copyAdClickToStripe(conversion);
    }
    return jsonOk({
      applied: true,
      subscriptionId: result.subscriptionId,
      tier: result.tier,
      status: result.status,
      zipClaimed: result.zipClaimed,
      zipConflict: result.zipConflict,
    });
  } catch (error) {
    logApiError("/api/webhooks/stripe", error);
    // Do NOT ack: let Stripe retry (with backoff) so a transient failure cannot drop a payment.
    return jsonError("Internal error while applying the event.", 500, "FULFILLMENT_FAILED");
  }
}
