/**
 * The one line beside every button that starts a MONTHLY checkout. True of monthly plans only:
 * never put it beside the yearly or 5-year prepaid buttons.
 */
export const MONTHLY_CHECKOUT_NOTE =
  "Month-to-month · Cancel anytime in Billing Portal · ZIP code locks only after payment confirms.";

/** How exclusivity works, said once and calmly wherever a ZIP code comes back available. */
export const ZIP_EXCLUSIVITY_NOTE =
  "One YPN USA loan officer holds each ZIP code. It becomes yours when your first payment on a paid plan confirms, and stays yours while that plan is active. The Free plan and the 15-day trial don't hold a ZIP code.";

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
  return available ? "Available · Not held by any loan officer" : "Claimed · Held by one loan officer";
}
