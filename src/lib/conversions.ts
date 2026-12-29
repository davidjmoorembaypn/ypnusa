import type Stripe from "stripe";
import { readDb, recordPaymentConversion } from "@/lib/db";
import type { PaymentConversionRecord } from "@/lib/types";

/**
 * Paid-conversion accounting. A "conversion" is a real customer whose live
 * payment Stripe confirmed (invoice.paid, amount > 0, livemode) AND whose
 * subscription this app has fulfilled (active in the revenue ledger).
 *
 * Deliberately NOT counted: test-mode events, $0 invoices (free trials, free
 * signups), invoices with no subscription, duplicate deliveries of the same
 * invoice/event, customers listed in CONVERSION_EXCLUDE_CUSTOMERS (existing
 * customers) and payments dated before CONVERSION_COUNT_FROM (ISO date).
 */

export type InvoiceLike = Stripe.Invoice & {
  subscription?: string | { id: string } | null;
  parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
};

/**
 * The PaymentIntent (pi_…) or charge (ch_…) that paid an invoice, when the event says so: the
 * invoice's own payment_intent or charge on older API versions, or its expanded payments list on
 * newer ones. Undefined when the event carries neither (then a refund cannot be matched to the plan).
 */
export function paymentRefOf(invoice: InvoiceLike): string | undefined {
  const legacy = invoice as unknown as { payment_intent?: string | { id: string } | null; charge?: string | { id: string } | null };
  const direct = idOf(legacy.payment_intent) ?? idOf(legacy.charge);
  if (direct) return direct;
  for (const item of invoice.payments?.data ?? []) {
    if (item.status && item.status !== "paid") continue;
    const ref = idOf(item.payment?.payment_intent as string | { id: string } | undefined) ?? idOf(item.payment?.charge as string | { id: string } | undefined);
    if (ref) return ref;
  }
  return undefined;
}

export function idOf(value: string | { id: string } | null | undefined): string | undefined {
  if (!value) return undefined;
  return typeof value === "string" ? value : value.id;
}

export function recordInvoicePaid(event: Stripe.Event): { recorded: boolean; reason?: string; firstForCustomer?: boolean } {
  if (event.type !== "invoice.paid") return { recorded: false, reason: "Not an invoice.paid event." };
  if (!event.livemode) return { recorded: false, reason: "Test-mode payment ignored." };

  const invoice = event.data.object as InvoiceLike;
  const customerId = idOf(invoice.customer as string | { id: string } | null);
  const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription) ?? idOf(invoice.subscription);
  const amount = typeof invoice.amount_paid === "number" ? invoice.amount_paid : 0;

  if (invoice.status !== "paid") return { recorded: false, reason: "Invoice is not paid." };
  if (amount <= 0) return { recorded: false, reason: "$0 invoice (trial or free) is not a payment." };
  if (!customerId || !subscriptionId || !invoice.id) {
    return { recorded: false, reason: "Invoice has no customer/subscription (not a subscription payment)." };
  }

  const record: PaymentConversionRecord = {
    id: invoice.id,
    eventId: event.id,
    recordedAt: new Date().toISOString(),
    paidAt: new Date((invoice.status_transitions?.paid_at ?? event.created) * 1000).toISOString(),
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscriptionId,
    amountPaidCents: amount,
    currency: invoice.currency,
    billingReason: invoice.billing_reason ?? undefined,
  };
  return recordPaymentConversion(record);
}

/** What Stripe's charge.refunded event says about the payment that was refunded. */
export interface RefundedCharge {
  customerId?: string;
  /** The whole charge, in cents, and its currency (not the refunded part). */
  amountCents: number;
  currency?: string;
  /** Unix seconds: when the card was charged. */
  chargedAt: number;
}

/** Stripe marks an invoice paid within seconds of the charge going through. */
const PAID_AFTER_CHARGE_SECONDS = { min: -60, max: 600 };

/**
 * The plan payments a refunded charge can be. Stripe's current webhook versions name no payment on
 * invoice.paid and no invoice on charge.refunded (seen on the live events of Dec 1 and Dec 5 2026),
 * so the two are matched on what both do say: the customer, the exact amount and the moment paid.
 */
export function planPaymentsMatchingCharge(charge: RefundedCharge): PaymentConversionRecord[] {
  if (!charge.customerId || !(charge.amountCents > 0)) return [];
  return readDb().paymentConversions.filter((payment) => {
    const seconds = Date.parse(payment.paidAt) / 1000 - charge.chargedAt;
    return (
      payment.stripeCustomerId === charge.customerId &&
      payment.amountPaidCents === charge.amountCents &&
      (!charge.currency || payment.currency === charge.currency) &&
      seconds >= PAID_AFTER_CHARGE_SECONDS.min &&
      seconds <= PAID_AFTER_CHARGE_SECONDS.max
    );
  });
}

export interface ConversionSummary {
  /** Distinct customers with at least one confirmed live payment. */
  paidCustomers: number;
  /** Of those, customers whose subscription is active in this app's ledger. */
  fulfilledCustomers: number;
  /** Qualifying conversions: paid AND fulfilled. This is the number that counts. */
  qualifyingConversions: number;
  paidButNotFulfilled: string[];
  /** Masked Stripe customer ids of qualifying conversions, earliest first. */
  qualifying: Array<{ customer: string; firstPaidAt: string; amountCents: number; tier?: string }>;
  excluded: { beforeCountFrom: number; excludedCustomers: number };
  goal: number;
}

function mask(id: string): string {
  return id.length <= 8 ? id : `${id.slice(0, 4)}…${id.slice(-4)}`;
}

export function summarizeConversions(
  env: { countFrom?: string; excludeCustomers?: string; goal?: number } = {
    countFrom: process.env.CONVERSION_COUNT_FROM,
    excludeCustomers: process.env.CONVERSION_EXCLUDE_CUSTOMERS,
  },
): ConversionSummary {
  const db = readDb();
  const countFrom = env.countFrom ? new Date(env.countFrom).getTime() : 0;
  const excluded = new Set(
    (env.excludeCustomers ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );

  let beforeCountFrom = 0;
  let excludedCustomers = 0;
  const firstByCustomer = new Map<string, PaymentConversionRecord>();
  for (const payment of [...db.paymentConversions].sort((a, b) => a.paidAt.localeCompare(b.paidAt))) {
    if (excluded.has(payment.stripeCustomerId)) {
      excludedCustomers += 1;
      continue;
    }
    if (countFrom && new Date(payment.paidAt).getTime() < countFrom) {
      beforeCountFrom += 1;
      continue;
    }
    if (!firstByCustomer.has(payment.stripeCustomerId)) firstByCustomer.set(payment.stripeCustomerId, payment);
  }

  const qualifying: ConversionSummary["qualifying"] = [];
  const paidButNotFulfilled: string[] = [];
  for (const [customer, payment] of firstByCustomer) {
    const subscription = db.revenueSubscriptions.find(
      (item) => item.stripeSubscriptionId === payment.stripeSubscriptionId && item.status === "active",
    );
    if (subscription) {
      qualifying.push({ customer: mask(customer), firstPaidAt: payment.paidAt, amountCents: payment.amountPaidCents, tier: subscription.tier });
    } else {
      paidButNotFulfilled.push(mask(customer));
    }
  }

  return {
    paidCustomers: firstByCustomer.size,
    fulfilledCustomers: qualifying.length,
    qualifyingConversions: qualifying.length,
    paidButNotFulfilled,
    qualifying,
    excluded: { beforeCountFrom, excludedCustomers },
    goal: env.goal ?? 3,
  };
}
