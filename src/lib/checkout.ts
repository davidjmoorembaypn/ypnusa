import { marketingUrl } from "@/lib/site";
import type { CurrentPaidTierId, PricingTierId } from "@/lib/pricing";
import type { SignupEntry } from "@/lib/funnel-events";
import { WEBSITE_CHECK_SIGNUP_PARTNER, websiteCheckPartnerCode } from "@/lib/website-check-campaign";

/**
 * Resolves where a pricing CTA should actually send someone.
 *
 * This app never hardcodes or invents a Stripe price ID or Payment Link —
 * there is no Stripe SDK/checkout-session code in this repo at all (see
 * docs/sso-handoff.md's "Billing" section and wp-plugins/ypnus-stripe-webhook
 * for why: Stripe billing is owned entirely by ypnus.com's WordPress plugin).
 *
 * Default behavior (no env vars set): every tier routes to
 * `ypnus.com/lo-signup.html?plan=<tier>`, exactly as it already does today —
 * that page/WordPress resolves the actual Stripe Payment Link per plan.
 *
 * Optional enhancement: if `NEXT_PUBLIC_STRIPE_PAYMENT_LINK_<TIER>` is set
 * for a paid tier, that exact URL is used instead — letting app.ypnus.com
 * link straight to Stripe Checkout without a hop through WordPress, for
 * whichever plans the business wants to configure that way. The value must
 * be a real, already-created Stripe Payment Link URL (from the Stripe
 * Dashboard) — this module only ever reads it from the environment, never
 * constructs or guesses one.
 */
const PAYMENT_LINK_ENV_VARS: Record<Exclude<PricingTierId, "free">, string> = {
  starter: "NEXT_PUBLIC_STRIPE_PAYMENT_LINK_STARTER",
  growth: "NEXT_PUBLIC_STRIPE_PAYMENT_LINK_GROWTH",
  pro: "NEXT_PUBLIC_STRIPE_PAYMENT_LINK_PRO",
  elite: "NEXT_PUBLIC_STRIPE_PAYMENT_LINK_ELITE",
};

/**
 * Live Stripe Payment Links for the November 2026 lineup, created in the Stripe
 * Dashboard on 2026-11-05 (monthly, 15-day trial, metadata ypnus_tier + pricing=2026-11).
 * Keyed by tier id: id "growth" is sold as Pro $99, "pro" as Growth $199, "elite" as
 * Exclusive $299 (see src/lib/pricing.ts). An env var above still wins when set.
 */
const NOVEMBER_2026_PAYMENT_LINKS: Partial<Record<PricingTierId, string>> = {
  growth: "https://buy.stripe.com/bJe5kC4ZQffXdGxghg3AY0L",
  pro: "https://buy.stripe.com/7sY14mdwm2tb7i93uu3AY0M",
  elite: "https://buy.stripe.com/5kQdR8akagk1auld543AY0N",
};

function configuredPaymentLink(tier: PricingTierId): string | null {
  if (tier === "free") return null;
  const envVar = PAYMENT_LINK_ENV_VARS[tier];
  const value = process.env[envVar]?.trim();
  return value || NOVEMBER_2026_PAYMENT_LINKS[tier] || null;
}

/**
 * `zip`, when given, carries a ZIP a visitor already checked (via TerritoryClaim)
 * through to signup so the territory they reserved is the one that gets locked —
 * mirrors signupHrefFor's zip passthrough in territory-claim.tsx. A direct Stripe
 * Payment Link carries it via `client_reference_id` — Stripe forwards that
 * straight onto the resulting checkout session, and `ypnus_stripe_resolve_checkout_zip`
 * (wp-plugins/ypnus-stripe-webhook.php) already reads it as its fallback when
 * `metadata.ypnus_zip` isn't set. Without this, a checkout through a direct
 * Payment Link would provision the customer without ever locking their territory.
 */
/**
 * Free accounts are created by the app's own emailed sign-in link (src/app/login):
 * the first sign-in for a new email creates the free account, then onboarding runs.
 * This replaced WordPress's lo-signup.html form, which can't create app logins.
 */
export const FREE_SIGNUP_HREF = "/login?next=%2Fonboarding";

/** Keep the marketing entry point in the existing post-login destination. */
export function freeSignupHref(entry: SignupEntry, zip?: string, partner?: string): string {
  const query = new URLSearchParams({ signup_entry: entry });
  if (zip && /^\d{5}$/.test(zip)) query.set("zip", zip);
  const code = entry === "website_check" ? websiteCheckPartnerCode(partner) : undefined;
  if (code) query.set(WEBSITE_CHECK_SIGNUP_PARTNER, code);
  return `/login?next=${encodeURIComponent(`/onboarding?${query}`)}`;
}

/**
 * The inverse of freeSignupHref's `zip`: reads it back off the `/onboarding` query string
 * that `/login?next=...` carries, so the sign-up page itself (src/app/login) can remind a
 * visitor who just checked a ZIP code which one it was, instead of showing a generic
 * "create your account" screen that loses the thread. Re-validates the format rather than
 * trusting the URL, since a visitor can edit query strings by hand.
 */
export function signupZipFromParams(entry: SignupEntry | "account" | undefined, params: URLSearchParams | null): string | undefined {
  if (entry !== "zip" || !params) return undefined;
  const zip = params.get("zip");
  return zip && /^\d{5}$/.test(zip) ? zip : undefined;
}

/** Adds the checked ZIP code as `client_reference_id` (see the note above) when one is given. */
function withZip(link: string, zip?: string): string {
  if (!zip) return link;
  const url = new URL(link);
  url.searchParams.set("client_reference_id", zip);
  return url.toString();
}

export function checkoutUrlForTier(tier: PricingTierId, zip?: string): string {
  if (tier === "free") return FREE_SIGNUP_HREF;
  const direct = configuredPaymentLink(tier);
  if (direct) return withZip(direct, zip);
  const params = new URLSearchParams({ plan: tier });
  if (zip) params.set("zip", zip);
  return marketingUrl(`/lo-signup.html?${params.toString()}`);
}

/** True when a direct Stripe Payment Link is configured for this tier (vs. falling back to lo-signup.html). */
export function hasDirectCheckoutLink(tier: PricingTierId): boolean {
  return configuredPaymentLink(tier) !== null;
}

/**
 * "Pay now & lock my ZIP code today": same monthly prices, no trial, so the first payment
 * (which is what locks a ZIP code) happens at checkout. Live Payment Links created in the
 * Stripe Dashboard; keyed by tier id like NOVEMBER_2026_PAYMENT_LINKS.
 */
const PAY_NOW_PAYMENT_LINKS: Readonly<Record<CurrentPaidTierId, string>> = {
  growth: "https://buy.stripe.com/14A00idwm3xf9qhe983AY0O",
  pro: "https://buy.stripe.com/aFa7sK9g6aZHgSJ0ii3AY0P",
  elite: "https://buy.stripe.com/28E8wO4ZQ3xf31T7KK3AY0Q",
};

/**
 * 5-year prepaid plans: one payment, ZIP code locked 5 years from payment (prices in
 * PREPAID_5Y, src/lib/pricing.ts). Live Payment Links created in the Stripe Dashboard.
 */
const PREPAID_5Y_PAYMENT_LINKS: Readonly<Record<CurrentPaidTierId, string>> = {
  growth: "https://buy.stripe.com/3cI28q63UebT1XP7KK3AY0R",
  pro: "https://buy.stripe.com/14A8wO2RI3xf45Xghg3AY0S",
  elite: "https://buy.stripe.com/7sY28qfEuaZH31T3uu3AY0T",
};

function isCurrentPaidTier(tier: PricingTierId): tier is CurrentPaidTierId {
  return tier === "growth" || tier === "pro" || tier === "elite";
}

/** Pay-now (no trial) checkout for a current paid plan; null for free and the retired starter tier. */
export function payNowUrlForTier(tier: PricingTierId, zip?: string): string | null {
  return isCurrentPaidTier(tier) ? withZip(PAY_NOW_PAYMENT_LINKS[tier], zip) : null;
}

/** 5-year prepaid checkout for a current paid plan; null for free and the retired starter tier. */
export function prepaid5yUrlForTier(tier: PricingTierId, zip?: string): string | null {
  return isCurrentPaidTier(tier) ? withZip(PREPAID_5Y_PAYMENT_LINKS[tier], zip) : null;
}
