import type { SqlClient } from "@/lib/persistence/sql-client";
import { appendAudit } from "./audit";
import type { GateDecision } from "./gate";
import type { LeaseKey } from "./leases";
import { POLICY_VERSION, type GateChannel } from "./policy";

/**
 * After the rules change (POLICY_VERSION), looks again at messages the OLD rules held at P2 or P3.
 * A P1 is never touched, by three separate guards: the query skips it, so does the update, and the
 * index the query uses does not contain it.
 *
 * Several workers can run at once: each takes rows no other has (SKIP LOCKED). The rows stay locked
 * while they are looked at, so batches are small and looked at side by side; the database drops a
 * transaction left idle for 15 seconds.
 */
export const MAX_REPLAY_BATCH = 25;

export interface ReplayResult {
  examined: number;
  released: LeaseKey[];
  stillHeld: number;
  blocked: number;
  cancelled: number;
  /** Could not be decided now (outside texting hours, a lookup failed). Tried again next time. */
  undecided: number;
}

export interface ReplayOptions {
  /** Runs the gate on the message as it is now. Null when the message no longer exists. */
  evaluate: (key: LeaseKey) => Promise<GateDecision | null>;
  policyVersion?: string;
  limit?: number;
}

export async function replayQuarantinedBatch(db: SqlClient, options: ReplayOptions): Promise<ReplayResult> {
  const policyVersion = options.policyVersion ?? POLICY_VERSION;
  const limit = Math.min(MAX_REPLAY_BATCH, Math.max(1, Math.trunc(options.limit ?? MAX_REPLAY_BATCH)));
  return db.transaction(async (tx) => {
    const { rows } = await tx.query<{ id: string; event_id: string; tenant_id: string; channel: GateChannel }>(
      `select id::text as id, event_id, tenant_id, channel from cerebro_dispatch_leases
        where status = 'QUARANTINED' and severity in ('P2', 'P3') and policy_version <> $1
        order by id limit $2 for update skip locked`,
      [policyVersion, limit],
    );
    const result: ReplayResult = { examined: rows.length, released: [], stillHeld: 0, blocked: 0, cancelled: 0, undecided: 0 };
    const looked = await Promise.all(
      rows.map(async (row) => {
        const key: LeaseKey = { eventId: row.event_id, tenantId: row.tenant_id, channel: row.channel };
        try {
          return { id: row.id, key, decision: await options.evaluate(key) };
        } catch {
          return { id: row.id, key, decision: undefined };
        }
      }),
    );
    for (const { id, key, decision } of looked) {
      // HELD means a text rule stopped it before its wording was read, so the wording is still unproven.
      if (decision === undefined || decision?.outcome === "HELD") {
        result.undecided += 1;
        continue;
      }
      const status = decision === null ? "CANCELLED" : decision.outcome === "ALLOWED" ? "PENDING" : decision.outcome;
      const severity = decision?.outcome === "QUARANTINED" ? decision.severity : null;
      const reason = decision === null ? "message_gone" : decision.outcome === "ALLOWED" ? null : decision.reason;
      const { rowCount } = await tx.query(
        `update cerebro_dispatch_leases
            set status = $2, severity = $3, reason = $4, policy_version = $5, payload_hash = coalesce($6, payload_hash),
                finished_at = case when $2 in ('BLOCKED', 'CANCELLED') then now() end, updated_at = now()
          where id = $1 and status = 'QUARANTINED' and severity in ('P2', 'P3')`,
        [id, status, severity, reason, policyVersion, decision?.payloadHash ?? null],
      );
      if (rowCount === 0) continue;
      if (status === "PENDING") result.released.push(key);
      else if (status === "QUARANTINED") result.stillHeld += 1;
      else if (status === "BLOCKED") result.blocked += 1;
      else result.cancelled += 1;
      await appendAudit(tx, {
        event: "replay_decision", actor: "cerebro:replay", tenantId: key.tenantId, eventRef: key.eventId, decision: status, severity,
        policyVersion, payloadHash: decision?.payloadHash ?? null, metadata: { channel: key.channel, reason },
      });
    }
    return result;
  });
}
