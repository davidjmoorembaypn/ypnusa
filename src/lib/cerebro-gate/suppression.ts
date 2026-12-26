import type { SqlClient, SqlExecutor } from "@/lib/persistence/sql-client";
import { appendAudit, type AuditActor } from "./audit";
import { computeLookupCandidates, computePhoneHash, type PepperRing } from "./phone-hash";

/**
 * The number-level STOP list in the database: one list for every officer, by phone hash.
 *
 * It is the second copy. The data file (src/lib/consent.ts, src/lib/sms-stops.ts) stays the one
 * that decides who opted out, and a text is stopped when either says so.
 */

/**
 * Everything about one number happens one at a time: a STOP, a START and the start of each send
 * take the same lock, held to the end of their transaction. So a send either began before the STOP
 * was recorded or sees it. All hashes of the number are locked, always in the same order.
 */
export async function lockNumber(tx: SqlExecutor, candidates: readonly string[]): Promise<void> {
  for (const hash of [...candidates].sort()) {
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 4))", [hash]);
  }
}

export async function isSuppressed(db: SqlExecutor, candidates: readonly string[]): Promise<boolean> {
  if (candidates.length === 0) throw new Error("No usable phone number to look up.");
  const { rows } = await db.query<{ stopped: boolean }>(
    "select exists (select 1 from sms_global_suppression where phone_hash = any($1::text[]) and active) as stopped",
    [candidates],
  );
  return rows[0].stopped;
}

export interface StopInput {
  phone: string;
  /** What caused it, once per cause: "twilio:<message id>" or "stop:<data file id>". A repeat changes nothing. */
  eventRef: string;
  source: string;
  actor: Extract<AuditActor, "webhook:twilio" | "cerebro:sync">;
  at?: Date;
}

export interface StopResult {
  status: "stopped" | "duplicate" | "invalid_number";
  consentsRevoked: number;
  leasesCancelled: number;
}

async function alreadyDone(tx: SqlExecutor, event: string, eventRef: string): Promise<boolean> {
  const { rows } = await tx.query<{ done: boolean }>(
    "select exists (select 1 from cerebro_audit_log where event_ref = $1 and event = $2) as done",
    [eventRef, event],
  );
  return rows[0].done;
}

/**
 * Records a STOP, all or nothing: the number goes on the list, every active consent for it is
 * marked withdrawn, everything waiting to be texted to it is cancelled, and one audit line is
 * added. Safe to repeat.
 */
export async function recordStop(db: SqlClient, ring: PepperRing, input: StopInput): Promise<StopResult> {
  const newest = computePhoneHash(ring, input.phone);
  const candidates = computeLookupCandidates(ring, input.phone);
  if (!newest) return { status: "invalid_number", consentsRevoked: 0, leasesCancelled: 0 };
  const at = (input.at ?? new Date()).toISOString();
  return db.transaction(async (tx) => {
    await lockNumber(tx, candidates);
    if (await alreadyDone(tx, "sms_stop", input.eventRef)) return { status: "duplicate" as const, consentsRevoked: 0, leasesCancelled: 0 };
    await tx.query(
      `insert into sms_global_suppression (phone_hash, pepper_version, source, first_stopped_at, last_stopped_at)
       values ($1, $2, $3, $4, $4)
       on conflict (phone_hash) do update set
         active = true, lifted_at = null, lifted_source = null, source = excluded.source,
         first_stopped_at = least(sms_global_suppression.first_stopped_at, excluded.first_stopped_at),
         last_stopped_at = greatest(sms_global_suppression.last_stopped_at, excluded.last_stopped_at),
         stop_count = sms_global_suppression.stop_count + 1`,
      [newest.hash, newest.pepperVersion, input.source, at],
    );
    const consents = await tx.query(
      `update tcpa_consent_records set revoked_at = greatest($2::timestamptz, granted_at), revoked_source = $3
        where phone_hash = any($1::text[]) and revoked_at is null`,
      [candidates, at, input.source],
    );
    const leases = await tx.query(
      `update cerebro_dispatch_leases
          set status = 'CANCELLED', severity = null, reason = 'sms_stopped', finished_at = now(), updated_at = now()
        where phone_hash = any($1::text[]) and channel = 'sms' and status in ('PENDING', 'QUARANTINED')`,
      [candidates],
    );
    await appendAudit(tx, {
      event: "sms_stop", actor: input.actor, eventRef: input.eventRef, phoneHash: newest.hash, decision: "SUPPRESSED",
      metadata: { source: input.source, consents_revoked: consents.rowCount, leases_cancelled: leases.rowCount },
    });
    return { status: "stopped" as const, consentsRevoked: consents.rowCount, leasesCancelled: leases.rowCount };
  });
}

/**
 * Records a START: the number may be texted again, under whichever pepper its STOP was stored. The
 * row stays, marked lifted. It gives nobody consent: that still needs its own entry.
 */
export async function recordStart(db: SqlClient, ring: PepperRing, input: StopInput): Promise<{ status: "lifted" | "not_stopped" | "duplicate" | "invalid_number" }> {
  const candidates = computeLookupCandidates(ring, input.phone);
  if (candidates.length === 0) return { status: "invalid_number" };
  return db.transaction(async (tx) => {
    await lockNumber(tx, candidates);
    if (await alreadyDone(tx, "sms_start", input.eventRef)) return { status: "duplicate" as const };
    const lifted = await tx.query(
      "update sms_global_suppression set active = false, lifted_at = $2, lifted_source = $3 where phone_hash = any($1::text[]) and active",
      [candidates, (input.at ?? new Date()).toISOString(), input.source],
    );
    if (lifted.rowCount === 0) return { status: "not_stopped" as const };
    await appendAudit(tx, { event: "sms_start", actor: input.actor, eventRef: input.eventRef, phoneHash: candidates[0], decision: "LIFTED", metadata: { source: input.source } });
    return { status: "lifted" as const };
  });
}
