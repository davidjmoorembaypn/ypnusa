import type { CurrentPaidTierId } from "@/lib/pricing";

/**
 * Plans sold through their own Stripe Payment Links beyond the monthly, pay-now and 5-year
 * links in src/lib/checkout.ts (prices approved by David on 2026-11-18):
 *   - pro_yearly: the Pro plan ($99/mo) billed yearly at $990. No trial, so the first
 *     payment happens at checkout and locks the ZIP code at once.
 *   - pro_founding_intro: the Pro plan ($99/mo) with a Founding Member Intro: the first 30 days
 *     cost $19 (an $80-off-once promotion code, FOUNDING19, first-time customers only), then it
 *     renews at $99 a month. No trial, so the first payment locks the ZIP code at once. Only
 *     new checkouts through this link; no existing subscription is touched.
 *   - extra_zip_monthly / extra_zip_yearly: one more exclusive ZIP code for an officer who
 *     already has a plan, $79 a month or $790 a year. An add-on holds its ZIP code but never
 *     grants plan access on its own (see entitlementForEmail).
 *
 * The webhook recognises a purchase by, in order: metadata `ypnus_plan` on the checkout or
 * subscription, the Payment Link id (plink_…) on the checkout session, or the price id
 * (price_…) on the subscription. Ids below are real Stripe ids from the Dashboard, never
 * made up; a plan without a `url` is simply not offered on the site.
 */
export type StripePlanKey = "pro_founding_intro" | "pro_yearly" | "extra_zip_monthly" | "extra_zip_yearly";

export interface StripePlan {
  key: StripePlanKey;
  /** Plan access it grants (ignored for an add-on, which grants none). */
  tier: CurrentPaidTierId;
  addon?: "extra_zip";
  /** Price as billed, in cents, and how often. */
  priceCents: number;
  interval: "month" | "year";
  /** Monthly equivalent, in cents, for revenue reporting. */
  monthlyPriceCents: number;
  /** A limited first-period price: what the first invoice costs, in cents, and for how many days. */
  intro?: { priceCents: number; days: number };
}

export const STRIPE_PLANS: Readonly<Record<StripePlanKey, StripePlan>> = {
  pro_founding_intro: {
    key: "pro_founding_intro",
    tier: "growth",
    priceCents: 9900,
    interval: "month",
    monthlyPriceCents: 9900,
    intro: { priceCents: 1900, days: 30 },
  },
  pro_yearly: { key: "pro_yearly", tier: "growth", priceCents: 99000, interval: "year", monthlyPriceCents: 8250 },
  extra_zip_monthly: {
    key: "extra_zip_monthly",
    tier: "growth",
    addon: "extra_zip",
    priceCents: 7900,
    interval: "month",
    monthlyPriceCents: 7900,
  },
  extra_zip_yearly: {
    key: "extra_zip_yearly",
    tier: "growth",
    addon: "extra_zip",
    priceCents: 79000,
    interval: "year",
    monthlyPriceCents: 6583,
  },
};

interface StripeIds {
  /** https://buy.stripe.com/… Payment Link URL. */
  url?: string;
  /** plink_… id of that Payment Link. */
  paymentLinkId?: string;
  /** price_… id the Payment Link sells. */
  priceId?: string;
  /** Promotion code that Checkout applies when the link opens (adds ?prefilled_promo_code=). */
  promoCode?: string;
}

/** Filled in from the Stripe Dashboard once each Payment Link exists. */
const STRIPE_IDS: Readonly<Record<StripePlanKey, StripeIds>> = {
  // Created in the live YPN INC Stripe account on 2026-12-20: Payment Link on the existing $99 monthly
  // price (no trial), with the $80-off-once coupon behind promotion code FOUNDING19. No priceId on
  // purpose: that $99 price is also sold by the regular Pro links, so the price must not identify this plan.
  pro_founding_intro: {
    url: "https://buy.stripe.com/00w8wO9g63xfaul1mm3AY0X",
    paymentLinkId: "plink_1UooUlBuaeDJIFLw8d8unurZ",
    promoCode: "FOUNDING19",
  },
  // Created in the live YPN INC Stripe account on 2026-11-20 (metadata ypnus_plan on each link and subscription).
  pro_yearly: {
    url: "https://buy.stripe.com/cNidR8eAqebTcCt6GG3AY0U",
    paymentLinkId: "plink_1UdvSbBuaeDJIFLw5iau4wWt",
    priceId: "price_1UdvS7BuaeDJIFLwAsfRMrYk",
  },
  extra_zip_monthly: {
    url: "https://buy.stripe.com/9B6cN4fEu7NveKB5CC3AY0V",
    paymentLinkId: "plink_1UdvScBuaeDJIFLwuSr99wDr",
    priceId: "price_1UdvSNBuaeDJIFLwZbYJRkMf",
  },
  extra_zip_yearly: {
    url: "https://buy.stripe.com/8x24gygIyffXbyp7KK3AY0W",
    paymentLinkId: "plink_1UdvSdBuaeDJIFLwvaAHzvE8",
    priceId: "price_1UdvSOBuaeDJIFLwbMqTrrlh",
  },
};

function isPlanKey(value: unknown): value is StripePlanKey {
  return typeof value === "string" && Object.hasOwn(STRIPE_PLANS, value);
}

/** Which of these plans a Stripe checkout or subscription is, if any. */
export function stripePlanFrom(input: {
  metadataPlan?: string | null;
  paymentLinkId?: string | null;
  priceId?: string | null;
}): StripePlanKey | undefined {
  const fromMetadata = input.metadataPlan?.trim().toLowerCase();
  if (isPlanKey(fromMetadata)) return fromMetadata;
  for (const key of Object.keys(STRIPE_IDS) as StripePlanKey[]) {
    const ids = STRIPE_IDS[key];
    if (input.paymentLinkId && ids.paymentLinkId === input.paymentLinkId) return key;
    if (input.priceId && ids.priceId === input.priceId) return key;
  }
  return undefined;
}

export function stripePlan(key: unknown): StripePlan | null {
  return isPlanKey(key) ? STRIPE_PLANS[key] : null;
}

/** Checkout link for a plan, with the ZIP code as Stripe's client_reference_id; null when not set up. */
export function stripePlanCheckoutUrl(key: StripePlanKey, zip?: string): string | null {
  const { url, promoCode } = STRIPE_IDS[key];
  if (!url) return null;
  if (!zip && !promoCode) return url;
  const link = new URL(url);
  if (zip) link.searchParams.set("client_reference_id", zip);
  if (promoCode) link.searchParams.set("prefilled_promo_code", promoCode);
  return link.toString();
}
