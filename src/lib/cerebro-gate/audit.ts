import type { SqlExecutor } from "@/lib/persistence/sql-client";
import type { Severity } from "./policy";

export type AuditActor = "cerebro:gate" | "cerebro:replay" | "cerebro:retention" | "cerebro:sync" | "webhook:twilio" | `user:${string}`;

export interface AuditLine {
  event: string;
  actor: AuditActor;
  tenantId?: string | null;
  eventRef?: string | null;
  phoneHash?: string | null;
  decision?: string | null;
  severity?: Severity | null;
  policyVersion?: string | null;
  payloadHash?: string | null;
  /** Counts, codes and ids only. Never a name, a number, an address or the message itself. */
  metadata?: Record<string, string | number | boolean | null>;
}

/** Adds one line to the audit log. The database refuses to change or remove it afterwards. */
export async function appendAudit(db: SqlExecutor, line: AuditLine): Promise<void> {
  await db.query(
    `insert into cerebro_audit_log (event, actor, mlo_user_id, event_ref, phone_hash, decision, severity, policy_version, payload_hash, metadata)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
    [
      line.event, line.actor, line.tenantId ?? null, line.eventRef ?? null, line.phoneHash ?? null, line.decision ?? null,
      line.severity ?? null, line.policyVersion ?? null, line.payloadHash ?? null, JSON.stringify(line.metadata ?? {}),
    ],
  );
}
