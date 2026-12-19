import { findAccountByEmail, normalizeEmail } from "@/lib/accounts";
import { NOT_SAVED, recordControlAudit, type ControlResult } from "@/lib/admin-controls";
import { StoreNotDurableError, writeDb } from "@/lib/db";
import { zipPlace } from "@/lib/geo/zip-geo";
import { generateId } from "@/lib/id";
import { MANUAL_LOCK_PREFIX, ZIP_HOLD_PREFIX, isManualZipRecord, isZipHold } from "@/lib/manual-zip";
import { refreshLedgerReadModel } from "@/lib/persistence/ledger-read-model";
import { onePlanAtATime, subscriptionRepository } from "@/lib/repositories";
import { isLiveSubscription } from "@/lib/subscription-live";
import type { AdminAuditRecord, RevenueSubscriptionRecord } from "@/lib/types";
import { isValidZip, normalizeZip } from "@/lib/zip-format";
import { isKnownZip } from "@/lib/zip-known";

/**
 * The owner's ZIP code manager (/admin/zips).
 *
 * - A lock or hold goes through the same claim step as a payment (saveWithZipClaim), so two
 *   people can never end up with one ZIP code and a paid one can never be taken over.
 * - Only locks and holds made here can be released here. A ZIP code a customer pays for is
 *   released by cancelling that plan in Stripe, never from this page.
 * - The audit entry is saved before the change. If it can't be saved, nothing is changed.
 */

export type ZipState = "open" | "paid" | "locked" | "held";

export interface ZipLookup {
  zip: string;
  place: string | null;
  state: ZipState;
  owner: string | null;
  since: string | null;
  /** The lock or hold made here, when there is one to release. */
  recordId: string | null;
  /** Loan officers on a free trial who picked this ZIP code and would lock it at their first payment. */
  waiting: string[];
}

export function parseZip(raw: unknown): string | null {
  const zip = normalizeZip(raw);
  return isValidZip(zip) && isKnownZip(zip) ? zip : null;
}

async function liveRecords(): Promise<RevenueSubscriptionRecord[]> {
  return (await subscriptionRepository().list()).filter(
    (record) => isLiveSubscription(record) && (record.source === "stripe_webhook" || record.source === "admin_adjustment"),
  );
}

export async function lookupZip(zip: string): Promise<ZipLookup> {
  const records = await liveRecords();
  const holder = records.find((record) => record.claimedZips.some((claim) => normalizeZip(claim) === zip)) ?? null;
  const place = zipPlace(zip);
  const manual = holder ? isManualZipRecord(holder) : false;
  return {
    zip,
    place: place ? `${place.city}, ${place.state}` : null,
    state: !holder ? "open" : isZipHold(holder) ? "held" : manual ? "locked" : "paid",
    owner: holder && !isZipHold(holder) ? (holder.ownerEmail ?? holder.company ?? "Unnamed account") : null,
    since: holder?.startedAt ?? null,
    recordId: manual && holder ? holder.id : null,
    waiting: records.filter((record) => normalizeZip(record.pendingZip) === zip).map((record) => record.ownerEmail ?? "Unnamed account"),
  };
}

export async function listManualZips(): Promise<{ zip: string; state: ZipState; owner: string | null; since: string }[]> {
  return (await liveRecords())
    .filter(isManualZipRecord)
    .flatMap((record) =>
      record.claimedZips.map((zip) => ({ zip, state: (isZipHold(record) ? "held" : "locked") as ZipState, owner: record.ownerEmail ?? null, since: record.startedAt })),
    )
    .sort((a, b) => a.zip.localeCompare(b.zip));
}

/** Notes the outcome on an entry that was saved before the change. Best effort: the entry already exists. */
function finishAudit(id: string, outcome: string): void {
  try {
    writeDb((db) => {
      const entry = db.adminAudit.find((item) => item.id === id);
      if (entry) entry.detail = `${entry.detail ?? ""} (${outcome})`.trim();
    });
  } catch {
    // The entry stays as "requested".
  }
}

/** Audit first, then the change, then its outcome on the same entry. */
async function audited(actorEmail: string, action: AdminAuditRecord["action"], zip: string, detail: string, run: () => Promise<ControlResult>): Promise<ControlResult> {
  let auditId: string;
  try {
    auditId = recordControlAudit(actorEmail, action, zip, detail);
  } catch (error) {
    if (error instanceof StoreNotDurableError) return { ok: false, message: NOT_SAVED };
    throw error;
  }
  try {
    const result = await run();
    finishAudit(auditId, result.ok ? "done" : `not done: ${result.message}`);
    return result;
  } catch (error) {
    finishAudit(auditId, "not done: an error stopped it");
    console.error("[admin-zips] The change failed.", error instanceof Error ? error.message : "unknown error");
    return { ok: false, message: "That didn't go through. Search the ZIP code again to see where it stands before you retry." };
  } finally {
    await refreshLedgerReadModel();
  }
}

function claim(record: RevenueSubscriptionRecord, zip: string, okMessage: string): Promise<ControlResult> {
  return onePlanAtATime(record.id, async () => {
    const subscriptions = subscriptionRepository();
    const outcome = await subscriptions.saveWithZipClaim(record, zip, { expected: null });
    if (outcome.zipClaimed) return { ok: true, message: okMessage };
    // Somebody else has it. Retire the empty record so it never shows up as a lock.
    await subscriptions.save({ ...outcome.record, status: "cancelled", claimedZips: [] });
    return { ok: false, message: `${zip} is already taken, so nothing was changed.` };
  });
}

function newRecord(idPrefix: string, fields: Partial<RevenueSubscriptionRecord>): RevenueSubscriptionRecord {
  const now = new Date().toISOString();
  return {
    id: generateId(idPrefix.replace(/_$/, "")),
    createdAt: now,
    startedAt: now,
    tier: "growth",
    status: "active",
    source: "admin_adjustment",
    addon: "extra_zip",
    monthlyPriceCents: 0,
    claimedZips: [],
    ...fields,
  };
}

export async function lockZipFor(actorEmail: string, zip: string, rawEmail: unknown): Promise<ControlResult> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, message: "Enter the loan officer's email address." };
  const account = findAccountByEmail(email);
  if (!account) return { ok: false, message: `No account uses ${email}. They need to sign in once before you can lock a ZIP code for them.` };
  if (account.suspendedAt) return { ok: false, message: "That account is suspended. Reactivate it first." };
  const current = await lookupZip(zip);
  if (current.state !== "open") return { ok: false, message: `${zip} isn't open, so it can't be locked. ${current.recordId ? "Release it first." : ""}`.trim() };
  return audited(actorEmail, "zip_lock", zip, `lock for ${email}`, () =>
    claim(newRecord(MANUAL_LOCK_PREFIX, { ownerEmail: email, company: account.name }), zip, `${zip} is locked for ${email}.`),
  );
}

export async function holdZip(actorEmail: string, zip: string): Promise<ControlResult> {
  const current = await lookupZip(zip);
  if (current.state !== "open") return { ok: false, message: `${zip} isn't open, so it can't be held.` };
  return audited(actorEmail, "zip_hold", zip, "hold", () =>
    claim(newRecord(ZIP_HOLD_PREFIX, { company: "Held by YPN USA" }), zip, `${zip} is held. Nobody can buy it until you release it.`),
  );
}

export async function releaseZip(actorEmail: string, zip: string): Promise<ControlResult> {
  const current = await lookupZip(zip);
  if (current.state === "open") return { ok: false, message: `${zip} is already open.` };
  const id = current.recordId;
  if (!id) return { ok: false, message: `${zip} belongs to a paying customer, so it can't be released here. Cancel their plan in Stripe and it opens by itself.` };
  return audited(actorEmail, "zip_release", zip, `release${current.owner ? ` from ${current.owner}` : " the hold"}`, () =>
    onePlanAtATime(id, async () => {
      const subscriptions = subscriptionRepository();
      const record = await subscriptions.findById(id);
      if (!record || !isManualZipRecord(record) || !isLiveSubscription(record)) return { ok: false, message: `${zip} changed while you were looking. Search it again.` };
      await subscriptions.save({ ...record, status: "cancelled" }, { expected: record });
      return { ok: true, message: `${zip} is open again.` };
    }),
  );
}
