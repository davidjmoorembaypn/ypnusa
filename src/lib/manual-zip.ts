import type { RevenueSubscriptionRecord } from "@/lib/types";

/**
 * ZIP codes the owner locks or holds by hand at /admin/zips.
 *
 * Both are ordinary "extra ZIP code" records (source admin_adjustment, addon extra_zip, $0), so
 * they go through the same atomic claim as a payment and can never take a ZIP code somebody paid
 * for. They grant no plan and are never counted as revenue.
 *
 *   lock  The ZIP code belongs to one loan officer (ownerEmail).
 *   hold  Nobody owns it. It can't be bought, and it is never counted or described as claimed:
 *         that would be false scarcity.
 *
 * Pure predicates with no data access, safe to import anywhere.
 */
export const MANUAL_LOCK_PREFIX = "manualzip_";
export const ZIP_HOLD_PREFIX = "ziphold_";

type IdOnly = Pick<RevenueSubscriptionRecord, "id">;

export function isZipHold(subscription: IdOnly): boolean {
  return subscription.id.startsWith(ZIP_HOLD_PREFIX);
}

/** A hand-made lock or hold, as opposed to something a customer pays for. */
export function isManualZipRecord(subscription: IdOnly): boolean {
  return subscription.id.startsWith(MANUAL_LOCK_PREFIX) || isZipHold(subscription);
}
