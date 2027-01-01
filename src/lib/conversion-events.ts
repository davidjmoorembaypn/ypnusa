import { PRICING_TIERS, PUBLIC_MONTHLY_PRICE_CENTS, type PricingTierId } from "@/lib/pricing";
import { STRIPE_PLANS } from "@/lib/stripe-plans";
import { track } from "@/lib/track";
import type { SeatStatus } from "@/lib/zip-seat";

/**
 * The headline conversion events for Google Analytics. Reference: docs/ANALYTICS_EVENTS.md.
 *
 * They are sent beside the older, finer-grained events (zip_check, begin_checkout, ...) so existing
 * reports keep working. Sending goes through track(): it only adds to the in-page queue that the
 * Analytics library reads once the page has loaded, so nothing here waits on the network.
 *
 * Privacy: never a name, email, phone number, NMLS number, message text or the ZIP code itself.
 */
export type LockBilling = "monthly" | "yearly" | "prepaid_5y" | "extra_zip_monthly" | "extra_zip_yearly";

/** Plan ids are older than the plan names (id "growth" is sold as Pro), so send the name people see. */
export function planParams(tier: PricingTierId): { plan_id: string; plan_tier: string; plan_price_monthly: number } {
  const plan = PRICING_TIERS.find((t) => t.id === tier);
  // The advertised price ($99), not the tier's internal figure (99.99).
  const cents = (PUBLIC_MONTHLY_PRICE_CENTS as Partial<Record<PricingTierId, number>>)[tier] ?? plan?.priceMonthlyCents ?? 0;
  return { plan_id: tier, plan_tier: plan?.name ?? tier, plan_price_monthly: cents / 100 };
}

/** An extra ZIP code is an add-on with its own price, not another Pro plan. */
const EXTRA_ZIP_PARAMS = { plan_id: "extra_zip", plan_tier: "Extra ZIP code", plan_price_monthly: STRIPE_PLANS.extra_zip_monthly.priceCents / 100 };

/** A ZIP code check that came back with an answer. */
export function trackZipCodeChecked(source: string, available: boolean): void {
  track("zip_code_checked", { source, available });
}

/**
 * /claim-your-zip-code: what the check said, a press on the claim button, and a saved waitlist
 * request. Each carries the seat status and nothing about the visitor or the ZIP code.
 */
export function trackSeatChecked(source: string, seatStatus: SeatStatus): void {
  track("zip_seat_checked", { source, seat_status: seatStatus });
}
export function trackSeatClaimClicked(source: string, seatStatus: SeatStatus): void {
  track("zip_seat_claim_clicked", { source, seat_status: seatStatus });
}
export function trackSeatWaitlistJoined(source: string, seatStatus: SeatStatus | "not_checked"): void {
  track("zip_seat_waitlist_joined", { source, seat_status: seatStatus });
}

/** The first message of a live Cerebro demo conversation. Once per conversation. */
export function trackCerebroDemoStarted(source: string, scenario?: string): void {
  track("cerebro_demo_started", { source, scenario: scenario ?? "typed" });
}

/** The calculator's embed code reached the clipboard. */
export function trackCalculatorEmbedCopied(source: string, branded: boolean): void {
  track("calculator_embed_copied", { source, branded });
}

/** A click through to a 15-day trial checkout. Stripe decides whether the trial really starts. */
export function trackTrialStarted(tier: PricingTierId, source: string): void {
  track("trial_started", { ...planParams(tier), source });
}

/** A click on a "Lock ZIP code" button. has_zip is false when the visitor still has to check one. */
export function trackPlanLockClicked(tier: PricingTierId, source: string, billing: LockBilling, hasZip: boolean): void {
  track("plan_lock_clicked", {
    ...(billing === "extra_zip_monthly" || billing === "extra_zip_yearly" ? EXTRA_ZIP_PARAMS : planParams(tier)),
    source,
    billing,
    has_zip: hasZip,
  });
}
