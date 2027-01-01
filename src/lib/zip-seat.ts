import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * Seat status for /claim-your-zip-code, read only from what GET /api/territory/check answered
 * (the paid ledger). Nothing here guesses:
 *   - "open": the ledger recognizes the ZIP code and no live paid plan holds it.
 *   - "claimed": a live paid plan holds it.
 *   - "not_open": five digits the ledger does not recognize. It is never shown as open.
 * Any other answer (a failed request, a missing field, another ZIP code's reply) is null: the page
 * then says the check did not work, and shows no status.
 */
export type SeatStatus = "open" | "claimed" | "not_open";

export const CLAIM_PAGE_PATH = "/claim-your-zip-code";
export const CLAIM_PAGE_URL = `${MARKETING_SITE_URL}${CLAIM_PAGE_PATH}`;

/** `source` on the saved waitlist request and on this page's Analytics events. */
export const CLAIM_PAGE_SOURCE = "claim_your_zip_code";
export const WAITLIST_SOURCE = "claim_zip_waitlist";

/** The page's last button points at the field itself, so following it also puts the cursor there. */
export const CHECKER_INPUT_ID = "zip-code-check";

export interface SeatResult {
  zip: string;
  status: SeatStatus;
  city: string | null;
  state: string | null;
}

export function seatResultFrom(requestedZip: string, body: unknown): SeatResult | null {
  if (!/^\d{5}$/.test(requestedZip) || typeof body !== "object" || body === null) return null;
  const data = body as Record<string, unknown>;
  if (data.ok !== true || data.zip !== requestedZip || data.source !== "ledger") return null;
  const city = typeof data.city === "string" && data.city ? data.city : null;
  const state = typeof data.state === "string" && data.state ? data.state : null;
  if (data.valid === false) return { zip: requestedZip, status: "not_open", city: null, state: null };
  if (data.valid !== true || typeof data.available !== "boolean") return null;
  return { zip: requestedZip, status: data.available ? "open" : "claimed", city, state };
}

/**
 * Owner-supplied result wording (Dec 31 2026). `{zip}` is the five digits. It says "the seat", not "the
 * Exclusive seat", because every paid plan locks the ZIP code (owner: "Change the wording").
 */
export const SEAT_COPY: Readonly<Record<SeatStatus, { label: string; message: string; button: string }>> = {
  open: {
    label: "Open",
    message: "Good news — {zip} is open. Claim the seat before another Mortgage Loan Officer does.",
    button: "Claim {zip} — $299/month",
  },
  claimed: {
    label: "Claimed",
    message: "{zip} is claimed. Join the waitlist and we will tell you if the seat opens.",
    button: "Join the Waitlist",
  },
  not_open: {
    label: "Not open yet",
    message: "We have not opened {zip} yet. Join the waitlist to be first in line.",
    button: "Join the Waitlist",
  },
};

export function seatText(template: string, zip: string): string {
  return template.replaceAll("{zip}", zip);
}

/** What goes in "I claimed ___": the ledger's city, or the ZIP code when it has no city on file. */
export function claimedPlace(result: Pick<SeatResult, "zip" | "city">): string {
  return result.city ?? `ZIP code ${result.zip}`;
}

export function claimShareText(place: string): string {
  return `I claimed ${place} on the YPN USA territory map. Mortgage Loan Officers: is your ZIP code still open? Check it: ${CLAIM_PAGE_URL}`;
}
