/**
 * The plain-words note shown under the "lock this ZIP code" buttons wherever an open ZIP code
 * offers checkout (home page and /claim-territory via TerritoryClaim, and /check-zip). One copy,
 * so the price and the trial rule can never differ between pages.
 */
export const OPEN_ZIP_CHECKOUT_NOTE =
  "Pro plan, $99/mo, cancel anytime. Locking pays the first month and locks your ZIP code today; your borrower page builds from your profile right after. The 15-day trial lets you try the tools first, but someone who pays sooner can take the ZIP code.";

/*
 * Wording for the ZIP code check result. Every number comes from the paid ledger
 * (checkPaidLedgerTerritory); nothing is rounded up, seeded or invented, because scarcity or
 * popularity that isn't real is false advertising and loan officers can check it.
 */

/**
 * The nationwide count of held ZIP codes is shown only once it says something. One or two held
 * ZIP codes (today that is the founder's own test purchase) reads as "nobody uses this", which is
 * neither helpful nor a fair picture of a product that just launched.
 */
export const CLAIMED_COUNT_MIN_TO_SHOW = 10;

/** "12 ZIP codes held by YPN USA loan officers nationwide", or null while the count is small. */
export function claimedCountLine(total: number): string | null {
  if (!Number.isFinite(total)) return null;
  const count = Math.floor(total);
  if (count < CLAIMED_COUNT_MIN_TO_SHOW) return null;
  return `${count.toLocaleString("en-US")} ZIP codes held by YPN USA loan officers nationwide`;
}

/** The badge on a ZIP code check result. One loan officer per ZIP code, so "held" is yes or no. */
export function zipStatusBadge(available: boolean): string {
  return available ? "Available · Not held by any loan officer" : "Locked · Held by one loan officer";
}
