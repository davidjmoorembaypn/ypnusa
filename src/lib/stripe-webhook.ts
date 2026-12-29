import Stripe from "stripe";
import type { FulfillmentPayload } from "@/lib/fulfillment";
import { parseCheckoutReference } from "@/lib/googleAds";
import { stripePlan, stripePlanFrom, type StripePlanKey } from "@/lib/stripe-plans";

/**
 * Verifies a Stripe webhook payload's signature against STRIPE_WEBHOOK_SECRET
 * and returns the parsed event. `Stripe.webhooks.constructEvent` is a static
 * signature check — it does not need a configured API key/secret key, only the
 * endpoint's own signing secret (the `whsec_...` value Stripe shows when the
 * endpoint is created).
 *
 * `rawBody` must be the exact, unparsed request body text Stripe sent — this
 * route must never run the body through request.json() first, or the
 * signature check fails.
 */
export function verifyStripeWebhookEvent(rawBody: string, signatureHeader: string | null): Stripe.Event {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not configured.");
  if (!signatureHeader) throw new Error("Missing stripe-signature header.");
  return Stripe.webhooks.constructEvent(rawBody, signatureHeader, secret);
}

/**
 * Payment Links created for the November 2026 lineup tag `ypnus_tier` with the NEW
 * public names (pro = $99, growth = $199, exclusive = $299) plus `pricing: "2026-11"`.
 * Older links use the tier ids directly (growth = $99.99, pro = $199.99, elite = $299.99).
 * Translate the new names to tier ids so a $99 checkout never provisions the $199 tier.
 */
const NOVEMBER_2026_NAME_TO_TIER: Record<string, string> = { pro: "growth", growth: "pro", exclusive: "elite" };

export function tierFromMetadata(metadata: Stripe.Metadata | null | undefined): string | undefined {
  const raw = metadata?.ypnus_tier?.trim().toLowerCase();
  if (!raw) return undefined;
  if (metadata?.pricing === "2026-11" || raw === "exclusive") return NOVEMBER_2026_NAME_TO_TIER[raw] ?? raw;
  return raw;
}

/**
 * What a subscription is on NOW. Switching plans in Stripe's billing portal changes the price but
 * leaves the metadata the original Payment Link put on the subscription, so the price's own
 * `ypnus_tier` wins when it has one. A named plan (e.g. the Founding Member Intro) gives way to the
 * plan the price itself is known by (e.g. Pro yearly), and is dropped once the price is for a
 * different tier or bills on a different schedule (Pro yearly moved to $99 a month). The intro's own
 * $99 price is shared, so it maps to no plan and the intro stays.
 * An add-on grants no tier, so its price never overrides it.
 */
function currentPlan(subscription: Stripe.Subscription): { tier?: string; plan?: StripePlanKey } {
  const price = subscription.items.data[0]?.price;
  const plan = stripePlanFrom({ metadataPlan: subscription.metadata?.ypnus_plan, priceId: price?.id });
  const priceTier = tierFromMetadata(price?.metadata);
  const tier = priceTier ?? tierFromMetadata(subscription.metadata);
  const known = stripePlan(plan);
  if (!known || known.addon) return { tier, plan };
  if (priceTier && priceTier !== known.tier) return { tier, plan: undefined };
  const pricePlan = stripePlan(stripePlanFrom({ priceId: price?.id }));
  if (pricePlan && !pricePlan.addon) return { tier, plan: pricePlan.key };
  const billedEvery = price?.recurring?.interval;
  // The plan's name went with its schedule, but not the access it sold, so its tier still counts.
  if (billedEvery && billedEvery !== known.interval) return { tier: tier ?? known.tier, plan: undefined };
  return { tier, plan };
}

/** What a Stripe price costs per month, in cents (a yearly price divided by 12); undefined when it can't be told. */
function monthlyCentsOf(price: Stripe.Price | undefined): number | undefined {
  const every = price?.recurring;
  if (!every || typeof price.unit_amount !== "number") return undefined;
  const months = { month: 1, year: 12 }[every.interval as string];
  return months ? Math.round(price.unit_amount / (months * (every.interval_count || 1))) : undefined;
}

/**
 * Maps a verified Stripe event into the same FulfillmentPayload shape
 * @/lib/fulfillment already applies (used today by the internal-secret
 * forwarder route). Returns null for an event type this app doesn't act on —
 * the caller should still ack it with 200 so Stripe stops retrying.
 *
 * For a subscription the current price's own metadata comes first (see currentPlan).
 * Otherwise tier resolution prefers Stripe metadata (every current live Payment Link
 * sets `ypnus_tier` on both the Payment Link itself — copied onto the
 * Checkout Session's own metadata — and on subscription_data.metadata —
 * copied onto the Subscription). This avoids needing to expand line_items,
 * which webhook payloads don't support. @/lib/fulfillment falls back to the
 * STRIPE_PRICE_ID_ / STRIPE_PRODUCT_ID_ env vars when no tier metadata is present.
 */
export function mapStripeEventToFulfillmentPayload(event: Stripe.Event): FulfillmentPayload | null {
  const eventCreatedAt = event.created;
  const eventId = event.id;

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const prepaid = prepaidTermFromMetadata(session.metadata);
      const plan = stripePlanFrom({
        metadataPlan: session.metadata?.ypnus_plan,
        paymentLinkId: typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id,
      });
      if (session.mode === "payment" && prepaid && typeof session.customer === "string") {
        const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
        if (!paymentIntentId) return null;
        // One-time prepaid plan (e.g. 5 years): keyed by its PaymentIntent so a refund finds it.
        return {
          stripeCustomerId: session.customer,
          stripeSubscriptionId: prepaidRecordKey(paymentIntentId),
          paymentIntentId,
          termYears: prepaid,
          zip: parseCheckoutReference(session.client_reference_id).zip,
          eventType: "checkout.session.completed",
          paymentStatus: session.payment_status,
          tier: tierFromMetadata(session.metadata),
          customerEmail: session.customer_details?.email ?? session.customer_email ?? undefined,
          eventCreatedAt,
          eventId,
        };
      }
      if (typeof session.subscription !== "string" || typeof session.customer !== "string") {
        // Not a subscription checkout (e.g. a one-time payment) — nothing for the
        // territory/tier ledger to do.
        return null;
      }
      return {
        stripeCustomerId: session.customer,
        stripeSubscriptionId: session.subscription,
        zip: parseCheckoutReference(session.client_reference_id).zip,
        eventType: "checkout.session.completed",
        paymentStatus: session.payment_status,
        tier: tierFromMetadata(session.metadata),
        plan,
        customerEmail: session.customer_details?.email ?? session.customer_email ?? undefined,
        eventCreatedAt,
        eventId,
      };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
      const firstItem = subscription.items.data[0];
      return {
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscription.id,
        eventType: event.type,
        subscriptionStatus: subscription.status,
        ...currentPlan(subscription),
        priceId: firstItem?.price?.id,
        priceMonthlyCents: monthlyCentsOf(firstItem?.price),
        productId: typeof firstItem?.price?.product === "string" ? firstItem.price.product : undefined,
        eventCreatedAt,
        eventId,
      };
    }
    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
      return {
        stripeCustomerId: customerId,
        stripeSubscriptionId: subscription.id,
        eventType: "customer.subscription.deleted",
        eventCreatedAt,
        eventId,
      };
    }
    case "charge.refunded": {
      // A full refund of a one-time prepaid plan cancels it and releases its ZIP code.
      // (Monthly plans release on customer.subscription.deleted.)
      const charge = event.data.object as Stripe.Charge;
      const paymentIntentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      const customerId = typeof charge.customer === "string" ? charge.customer : charge.customer?.id;
      if (!charge.refunded || !paymentIntentId || !customerId) return null;
      return {
        stripeCustomerId: customerId,
        stripeSubscriptionId: prepaidRecordKey(paymentIntentId),
        eventType: "customer.subscription.deleted",
        eventCreatedAt,
        eventId,
      };
    }
    default:
      return null;
  }
}

/** Ledger key for a one-time prepaid purchase (there is no Stripe subscription id). */
export function prepaidRecordKey(paymentIntentId: string): string {
  return `prepaid_${paymentIntentId}`;
}

/** Years of a prepaid term from checkout metadata (`ypnus_term: "5y"`), else undefined. */
export function prepaidTermFromMetadata(metadata: Stripe.Metadata | null | undefined): number | undefined {
  const match = /^(\d{1,2})y$/.exec(metadata?.ypnus_term?.trim().toLowerCase() ?? "");
  const years = match ? Number(match[1]) : NaN;
  return years > 0 && years <= 10 ? years : undefined;
}
