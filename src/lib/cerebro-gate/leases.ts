import type { SqlClient, SqlExecutor } from "@/lib/persistence/sql-client";
import { appendAudit } from "./audit";
import type { GateDecision } from "./gate";
import type { GateChannel, Severity } from "./policy";
import { lockNumber } from "./suppression";

/**
 * Who may send a message, and that it is sent once. One row per message (officer, event, channel);
 * whoever turns it from PENDING to IN_FLIGHT holds it for a few minutes and is the only one who may
 * send. If the holder dies, the lease runs out and another may take it, with a higher attempt
 * number, after which the first holder's updates are refused. A SENT row can never change again:
 * the database itself refuses it.
 *
 * All times are the database's clock, so servers with different clocks agree.
 */

/** As long as the data file's own send claim (SEND_CLAIM_MS in src/lib/cerebro-dispatch.ts). */
export const LEASE_SECONDS = 600;

export interface LeaseKey {
  eventId: string;
  tenantId: string;
  channel: GateChannel;
}

export interface LeaseRequest extends LeaseKey {
  /** For a text: every hash the number may be stored under, newest first. */
  phoneCandidates?: readonly string[];
  payloadHash: string;
  policyVersion: string;
  owner: string;
  leaseSeconds?: number;
}

export interface Lease extends LeaseKey {
  id: string;
  owner: string;
  attempt: number;
  payloadHash: string;
  policyVersion: string;
  /** True when it was taken over from a holder that ran out of time. That message may already have gone. */
  reclaimed: boolean;
}

export type LeaseStatus = "PENDING" | "IN_FLIGHT" | "SENT" | "FAILED" | "BLOCKED" | "QUARANTINED" | "CANCELLED";

export type AcquireResult =
  | { status: "acquired"; lease: Lease }
  /** The number said STOP. */
  | { status: "stopped" }
  /** Someone else holds it, it is waiting for a person, or it is over. */
  | { status: "unavailable"; leaseStatus: LeaseStatus };

const BY_KEY = "tenant_id = $1 and event_id = $2 and channel = $3";

function phoneOf(request: Pick<LeaseRequest, "channel" | "phoneCandidates">): readonly string[] {
  const candidates = request.phoneCandidates ?? [];
  if (request.channel === "sms" && candidates.length === 0) throw new Error("A text lease needs the number's hash.");
  return candidates;
}

export async function acquireLease(db: SqlClient, request: LeaseRequest): Promise<AcquireResult> {
  const candidates = phoneOf(request);
  const key = [request.tenantId, request.eventId, request.channel];
  return db.transaction(async (tx) => {
    if (candidates.length > 0) await lockNumber(tx, candidates);
    await tx.query(
      `insert into cerebro_dispatch_leases (tenant_id, event_id, channel, phone_hash, payload_hash, policy_version)
       values ($1, $2, $3, $4, $5, $6) on conflict on constraint cerebro_dispatch_leases_one_per_event do nothing`,
      [...key, candidates[0] ?? null, request.payloadHash, request.policyVersion],
    );
    if (candidates.length > 0) {
      const { rows } = await tx.query("select 1 from sms_global_suppression where phone_hash = any($1::text[]) and active limit 1", [candidates]);
      if (rows.length > 0) {
        // One in flight is left to its holder, whose own last check (confirmSend) stops it.
        await tx.query(
          `update cerebro_dispatch_leases set status = 'BLOCKED', severity = null, reason = 'sms_stopped', finished_at = now(), updated_at = now()
            where ${BY_KEY} and status in ('PENDING', 'QUARANTINED')`,
          key,
        );
        return { status: "stopped" as const };
      }
    }
    // The row lock makes two takers queue up here; the second then sees IN_FLIGHT and gets nothing.
    const before = await tx.query<{ status: LeaseStatus; free: boolean }>(
      `select status, (status = 'PENDING' or (status = 'IN_FLIGHT' and lease_expires_at < clock_timestamp())) as free
         from cerebro_dispatch_leases where ${BY_KEY} for update`,
      key,
    );
    const { status, free } = before.rows[0];
    if (!free) return { status: "unavailable" as const, leaseStatus: status };
    const taken = await tx.query<{ id: string; attempt: number }>(
      `update cerebro_dispatch_leases
          set status = 'IN_FLIGHT', lease_owner = $4, lease_expires_at = clock_timestamp() + make_interval(secs => $5),
              attempt = attempt + 1, payload_hash = $6, policy_version = $7, phone_hash = $8, reason = null, updated_at = now()
        where ${BY_KEY}
        returning id::text as id, attempt`,
      [...key, request.owner, request.leaseSeconds ?? LEASE_SECONDS, request.payloadHash, request.policyVersion, candidates[0] ?? null],
    );
    const reclaimed = status === "IN_FLIGHT";
    const lease: Lease = {
      eventId: request.eventId, tenantId: request.tenantId, channel: request.channel, owner: request.owner,
      payloadHash: request.payloadHash, policyVersion: request.policyVersion, ...taken.rows[0], reclaimed,
    };
    if (reclaimed) {
      await appendAudit(tx, { event: "lease_reclaimed", actor: "cerebro:gate", tenantId: request.tenantId, eventRef: request.eventId, decision: "IN_FLIGHT", metadata: { attempt: lease.attempt } });
    }
    return { status: "acquired" as const, lease };
  });
}

/**
 * The last look, right before the message is handed to the provider: is this lease still ours and
 * in time, and has the number not said STOP since? A STOP that comes in after this answer was too
 * late for this one message, and stops every later one.
 */
export async function confirmSend(db: SqlClient, lease: Lease, phoneCandidates: readonly string[] = []): Promise<"go" | "stopped" | "lost"> {
  return db.transaction(async (tx) => {
    if (phoneCandidates.length > 0) {
      await lockNumber(tx, phoneCandidates);
      const { rows } = await tx.query("select 1 from sms_global_suppression where phone_hash = any($1::text[]) and active limit 1", [phoneCandidates]);
      if (rows.length > 0) {
        await finish(tx, lease, "BLOCKED", "sms_stopped");
        return "stopped" as const;
      }
    } else if (lease.channel === "sms") throw new Error("A text needs the number's hash.");
    const { rows } = await tx.query(
      `select 1 from cerebro_dispatch_leases
        where id = $1 and status = 'IN_FLIGHT' and lease_owner = $2 and attempt = $3 and payload_hash = $4 and lease_expires_at > clock_timestamp()`,
      [lease.id, lease.owner, lease.attempt, lease.payloadHash],
    );
    return rows.length > 0 ? ("go" as const) : ("lost" as const);
  });
}

async function finish(tx: SqlExecutor, lease: Lease, status: Exclude<LeaseStatus, "IN_FLIGHT" | "QUARANTINED">, reason: string | null, providerMessageId?: string): Promise<boolean> {
  const { rowCount } = await tx.query(
    `update cerebro_dispatch_leases
        set status = $4, reason = $5, provider_message_id = $6, lease_owner = null, lease_expires_at = null,
            finished_at = case when $4 = 'PENDING' then null else now() end, updated_at = now()
      where id = $1 and status = 'IN_FLIGHT' and lease_owner = $2 and attempt = $3`,
    [lease.id, lease.owner, lease.attempt, status, reason, providerMessageId ?? null],
  );
  return rowCount === 1;
}

/** Marks the message sent, for good. False when the lease had already been taken over: that is worth an alert. */
export async function markSent(db: SqlClient, lease: Lease, providerMessageId?: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const kept = await finish(tx, lease, "SENT", null, providerMessageId);
    await appendAudit(tx, {
      event: kept ? "message_sent" : "message_sent_after_lease_lost", actor: "cerebro:gate", tenantId: lease.tenantId, eventRef: lease.eventId,
      decision: "SENT", policyVersion: lease.policyVersion, payloadHash: lease.payloadHash, metadata: { channel: lease.channel, attempt: lease.attempt },
    });
    return kept;
  });
}

/**
 * Gives the lease up without a confirmed send. "PENDING": the provider clearly refused, so it may
 * be tried again. "FAILED": it is not known whether it went out (a timeout), so it is not tried
 * again by itself; a second copy of a text is worse than a missing one.
 */
export async function releaseLease(db: SqlExecutor, lease: Lease, status: "PENDING" | "FAILED" | "BLOCKED" | "CANCELLED", reason: string): Promise<boolean> {
  return finish(db, lease, status, reason);
}

/**
 * Writes down a "no" from the gate, and one audit line when the answer changed (a message held all
 * night is looked at every five minutes and must not add a line each time). Never touches a message
 * that is being sent or is over, never changes a P1, and never turns a kept message into a waiting one.
 */
export async function recordGateDecision(db: SqlClient, request: Omit<LeaseRequest, "owner" | "leaseSeconds">, decision: Exclude<GateDecision, { outcome: "ALLOWED" }>): Promise<{ changed: boolean }> {
  const candidates = phoneOf(request);
  const status: LeaseStatus = decision.outcome === "HELD" ? "PENDING" : decision.outcome;
  const severity: Severity | null = decision.outcome === "QUARANTINED" ? decision.severity : null;
  return db.transaction(async (tx) => {
    const { rowCount } = await tx.query(
      `insert into cerebro_dispatch_leases as l (tenant_id, event_id, channel, phone_hash, payload_hash, policy_version, status, severity, reason, finished_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, case when $7 = 'BLOCKED' then now() end)
       on conflict on constraint cerebro_dispatch_leases_one_per_event do update
         set phone_hash = excluded.phone_hash, payload_hash = excluded.payload_hash, policy_version = excluded.policy_version, status = excluded.status,
             severity = excluded.severity, reason = excluded.reason, finished_at = excluded.finished_at, updated_at = now()
         where (l.status = 'PENDING' or (l.status = 'QUARANTINED' and l.severity <> 'P1' and excluded.status <> 'PENDING'))
           and (l.status, l.severity, l.reason, l.policy_version, l.payload_hash)
               is distinct from (excluded.status, excluded.severity, excluded.reason, excluded.policy_version, excluded.payload_hash)`,
      [request.tenantId, request.eventId, request.channel, candidates[0] ?? null, request.payloadHash, decision.policyVersion, status, severity, decision.reason],
    );
    if (rowCount === 0) return { changed: false };
    await appendAudit(tx, {
      event: "gate_decision", actor: "cerebro:gate", tenantId: request.tenantId, eventRef: request.eventId, phoneHash: candidates[0] ?? null,
      decision: decision.outcome, severity, policyVersion: decision.policyVersion, payloadHash: request.payloadHash,
      metadata: { channel: request.channel, reason: decision.reason, ...(decision.outcome === "QUARANTINED" ? { findings: decision.findings.map(({ id }) => id).join(",") } : {}) },
    });
    return { changed: true };
  });
}

/**
 * The only way back for a message that was kept or stopped: a person decided it, after it was
 * stopped. One kept for its wording needs new wording (the gate would only keep the same words
 * again); any other needs their approval. It goes to PENDING and through the whole gate again.
 */
export async function releaseByPerson(db: SqlClient, key: LeaseKey, by: { userId: string; payloadHash: string; approvedAt?: Date }): Promise<boolean> {
  if (!by.userId.trim()) throw new Error("A release needs the person who made it.");
  return db.transaction(async (tx) => {
    const { rowCount } = await tx.query(
      `update cerebro_dispatch_leases set status = 'PENDING', severity = null, reason = null, finished_at = null, payload_hash = $4, updated_at = now()
        where ${BY_KEY} and updated_at < $5 and ((status = 'QUARANTINED' and payload_hash <> $4) or status in ('BLOCKED', 'FAILED', 'CANCELLED'))`,
      [key.tenantId, key.eventId, key.channel, by.payloadHash, (by.approvedAt ?? new Date()).toISOString()],
    );
    if (rowCount === 0) return false;
    await appendAudit(tx, { event: "released_by_person", actor: `user:${by.userId}`, tenantId: key.tenantId, eventRef: key.eventId, decision: "PENDING", payloadHash: by.payloadHash, metadata: { channel: key.channel } });
    return true;
  });
}
