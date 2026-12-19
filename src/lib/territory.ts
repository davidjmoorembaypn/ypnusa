import { readDb, writeDb } from "./db";
import { paidLedgerSnapshot } from "@/lib/persistence/ledger-read-model";
import { isZipHold } from "@/lib/manual-zip";
import { isLiveSubscription } from "@/lib/subscription-live";
import { isValidZip, normalizeZip } from "@/lib/zip-format";
import type { DemoRequestRecord, RevenueSubscriptionRecord } from "./types";

/**
 * Exclusive ZIP-code territory logic.
 *
 * A territory is a 5-digit ZIP that a single loan officer owns exclusively —
 * every borrower lead generated in that ZIP routes only to them. Availability is
 * computed only from real claims:
 *   1. Live paid subscriptions (active or trialing) that hold the ZIP.
 *   2. Reservations captured through the marketing site (demo requests that
 *      named a ZIP).
 *
 * There is deliberately no seeded list of "taken" ZIPs: showing a ZIP as owned when
 * nobody owns it is false scarcity. Seeded demo subscriptions (source "seed") never
 * count either.
 *
 * This intentionally does not depend on an external ZIP database: it validates
 * format and answers "is this territory still open?" — which is the question a
 * prospective subscriber actually asks.
 */

export interface TerritoryCheckResult {
  ok: boolean;
  zip: string;
  valid: boolean;
  available: boolean;
  /** Real claims only (seeds never count). Shown to visitors only once it reaches CLAIMED_COUNT_MIN_TO_SHOW (@/lib/claim-copy). */
  totalClaimed: number;
  message: string;
}

export { isValidZip, normalizeZip };

function liveClaimedZips(): Set<string> {
  const db = readDb();
  return mergeClaimedZips(db.demoRequests, db.revenueSubscriptions);
}

/**
 * ZIP scarcity must reflect paid, durable claims (active revenue subscriptions; a free trial holds no ZIP)
 * as well as the softer demo-request signal — otherwise a ZIP someone already paid for
 * would still show "available" to the next visitor. Stripe billing/entitlement is owned
 * by ypnus.com's ypnus-stripe-webhook plugin, not this local store — see docs/sso-handoff.md.
 */
function mergeClaimedZips(
  demoRequests: DemoRequestRecord[],
  revenueSubscriptions: RevenueSubscriptionRecord[],
): Set<string> {
  const claimed = new Set<string>();
  demoRequests.forEach((request) => {
    const zip = normalizeZip(request.zip);
    if (isValidZip(zip)) claimed.add(zip);
  });
  revenueSubscriptions
    .filter(
      (subscription) =>
        // Seeded demo subscriptions are not real claims.
        subscription.source !== "seed" && subscription.status === "active",
    )
    .forEach((subscription) => {
      subscription.claimedZips.forEach((rawZip) => {
        const zip = normalizeZip(rawZip);
        if (isValidZip(zip)) claimed.add(zip);
      });
    });
  return claimed;
}

export function totalClaimedTerritories(): number {
  const merged = liveClaimedZips();
  return merged.size;
}

/** Build a territory result from an already-computed set of live claims. */
function buildResult(zip: string, claimedZips: Set<string>): TerritoryCheckResult {
  const totalClaimed = claimedZips.size;

  if (!isValidZip(zip)) {
    return {
      ok: true,
      zip,
      valid: false,
      available: false,
      totalClaimed,
      message: "Enter a valid 5-digit ZIP code to check territory availability.",
    };
  }

  const claimed = claimedZips.has(zip);
  return {
    ok: true,
    zip,
    valid: true,
    available: !claimed,
    totalClaimed,
    message: claimed
      ? `Territory ${zip} is already owned. Join the waitlist and we'll alert you the moment it reopens.`
      : `Territory ${zip} is available — reserve it before another officer does.`,
  };
}

/**
 * Every ZIP code held by a live paid subscription (Stripe or admin adjustment). Seeds, trials and
 * demo requests hold nothing.
 *
 * Answers from this app's data file unless the ZIP code ledger has been moved to PostgreSQL
 * (YPN_LEDGER_STORE, see @/lib/persistence/mode): then it answers from PostgreSQL's ledger, and
 * falls back to the data file whenever PostgreSQL has no fresh answer.
 */
export function paidLedgerClaimedZips(): Set<string> {
  const claimed = paidLedgerSnapshot(() => paidLedgerClaimedZipsFromDataFile());
  // A ZIP code the owner is holding belongs to nobody, so it is never counted or listed as claimed.
  for (const zip of heldZips()) claimed.delete(zip);
  return claimed;
}

/** ZIP codes the owner put on hold at /admin/zips: not for sale, and not claimed by anyone. */
export function heldZips(now: number = Date.now()): Set<string> {
  const held = new Set<string>();
  for (const record of readDb().revenueSubscriptions) {
    if (!isZipHold(record) || !isLiveSubscription(record, now)) continue;
    for (const zip of record.claimedZips) held.add(normalizeZip(zip));
  }
  return held;
}

/** The same ledger, always computed from the data file. The fallback and the comparison baseline. */
export function paidLedgerClaimedZipsFromDataFile(now: number = Date.now()): Set<string> {
  const claimed = new Set<string>();
  readDb()
    .revenueSubscriptions.filter(
      (subscription) =>
        // Only paid records hold claimedZips now (a trial's ZIP code waits in pendingZip
        // until the first payment); expired prepaid terms and cancellations release it.
        isLiveSubscription(subscription, now) &&
        (subscription.source === "stripe_webhook" || subscription.source === "admin_adjustment"),
    )
    .forEach((subscription) =>
      subscription.claimedZips.forEach((rawClaim) => {
        const claim = normalizeZip(rawClaim);
        if (isValidZip(claim)) claimed.add(claim);
      }),
    );
  return claimed;
}

/**
 * Availability from this app's own paid ledger only: ZIPs held by active or trialing subscriptions that
 * came from Stripe or an admin adjustment. Demo seeds and soft demo-request holds are ignored.
 * This app is the system of record for territories (WordPress is retired); every availability
 * answer goes through here by way of @/lib/territory-ledger.
 */
export function checkPaidLedgerTerritory(rawZip: unknown): TerritoryCheckResult {
  const zip = normalizeZip(rawZip);
  const claimed = paidLedgerClaimedZips();

  if (!isValidZip(zip)) {
    return {
      ok: true,
      zip,
      valid: false,
      available: false,
      totalClaimed: claimed.size,
      message: "Enter a valid 5-digit ZIP code to check territory availability.",
    };
  }
  const taken = claimed.has(zip);
  if (!taken && heldZips().has(zip)) {
    return { ok: true, zip, valid: true, available: false, totalClaimed: claimed.size, message: `ZIP code ${zip} isn't available right now. Join the waitlist and we'll tell you if it opens.` };
  }
  return {
    ok: true,
    zip,
    valid: true,
    available: !taken,
    totalClaimed: claimed.size,
    message: taken
      ? `Territory ${zip} is already owned. Join the waitlist and we'll alert you the moment it reopens.`
      : `Territory ${zip} is available. Reserve it before another officer does.`,
  };
}

export function checkTerritory(rawZip: unknown): TerritoryCheckResult {
  // Read the live claim set once (readDb deep-clones the store, so avoid doing it twice).
  return buildResult(normalizeZip(rawZip), liveClaimedZips());
}

/**
 * Persist a demo request and compute territory availability in one writeDb.
 *
 * Availability is read from the live store inside the mutator, immediately
 * before the push, so a second overlapping claim for the same ZIP sees the
 * first reservation and returns waitlist copy instead of a duplicate activation.
 */
export function appendDemoRequestWithTerritoryCheck(
  record: DemoRequestRecord,
): TerritoryCheckResult | null {
  const zip = normalizeZip(record.zip);
  if (!zip) {
    writeDb((db) => {
      db.demoRequests.push(record);
    });
    return null;
  }

  let territory: TerritoryCheckResult | null = null;

  writeDb((db) => {
    territory = buildResult(zip, mergeClaimedZips(db.demoRequests, db.revenueSubscriptions));
    db.demoRequests.push(record);
  });

  return territory;
}
