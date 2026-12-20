import type { SqlExecutor } from "@/lib/persistence/sql-client";

/**
 * Cerebro Phase 1 job queue on PostgreSQL (tables from migration 0003_cerebro_jobs).
 *
 * Nothing here runs on its own: no worker is started and no job handler exists yet. These are the
 * building blocks a worker uses, each one safe with several workers and several servers at once.
 */

export const CEREBRO_JOB_TYPES = [
  "lead_triage",
  "doc_checklist_nudge",
  "weekly_market_digest",
  "outbound_sms_draft",
  "outbound_email_draft",
] as const;
export type CerebroJobType = (typeof CEREBRO_JOB_TYPES)[number];

export type CerebroJobStatus = "queued" | "running" | "awaiting_approval" | "succeeded" | "failed" | "cancelled";

export interface CerebroJob {
  id: string;
  mlo_user_id: string;
  zip: string | null;
  job_type: CerebroJobType;
  idempotency_key: string;
  payload: Record<string, unknown>;
  status: CerebroJobStatus;
  attempts: number;
  max_attempts: number;
  run_after: Date;
  locked_at: Date | null;
  locked_by: string | null;
  token_budget: number;
  tokens_used: number;
  cost_cents: number;
  last_error: string | null;
}

/** A job whose worker has held it this long without finishing is treated as abandoned. */
export const DEFAULT_STALE_LOCK_SECONDS = 10 * 60;

export interface EnqueueInput {
  mloUserId: string;
  jobType: CerebroJobType;
  idempotencyKey: string;
  zip?: string | null;
  payload?: Record<string, unknown>;
  runAfter?: Date;
  maxAttempts?: number;
  tokenBudget?: number;
}

/** Queues a job. The same idempotency key twice keeps the first job: returns its id and `created: false`. */
export async function enqueueCerebroJob(db: SqlExecutor, input: EnqueueInput): Promise<{ id: string; created: boolean }> {
  const inserted = await db.query<{ id: string }>(
    `insert into cerebro_jobs (mlo_user_id, job_type, idempotency_key, zip, payload, run_after, max_attempts, token_budget)
     values ($1, $2, $3, $4, $5::jsonb, coalesce($6::timestamptz, now()), coalesce($7::int, 3), coalesce($8::int, 4000))
     on conflict (idempotency_key) do nothing
     returning id::text as id`,
    [
      input.mloUserId,
      input.jobType,
      input.idempotencyKey,
      input.zip ?? null,
      JSON.stringify(input.payload ?? {}),
      input.runAfter?.toISOString() ?? null,
      input.maxAttempts ?? null,
      input.tokenBudget ?? null,
    ],
  );
  if (inserted.rows[0]) return { id: inserted.rows[0].id, created: true };
  const existing = await db.query<{ id: string }>("select id::text as id from cerebro_jobs where idempotency_key = $1", [
    input.idempotencyKey,
  ]);
  return { id: existing.rows[0].id, created: false };
}

/**
 * Takes the next due job for `workerId`, or null when there is none. Workers skip rows another
 * worker has locked instead of waiting. A job whose worker died (locked longer than
 * `staleLockSeconds`) is taken back and retried; one that has used up its attempts is marked
 * failed instead, so nothing stays "running" forever.
 */
export async function claimNextCerebroJob(
  db: SqlExecutor,
  workerId: string,
  staleLockSeconds = DEFAULT_STALE_LOCK_SECONDS,
): Promise<CerebroJob | null> {
  await db.query(
    `update cerebro_jobs
        set status = 'failed', locked_at = null, locked_by = null, updated_at = now(),
            last_error = coalesce(last_error, 'The worker stopped responding on the last attempt.')
      where status = 'running' and locked_at < now() - make_interval(secs => $1) and attempts >= max_attempts`,
    [staleLockSeconds],
  );
  const claimed = await db.query<CerebroJob>(
    `update cerebro_jobs
        set status = 'running', locked_at = now(), locked_by = $1, attempts = attempts + 1, updated_at = now()
      where id = (
        select id from cerebro_jobs
         where attempts < max_attempts
           and ((status = 'queued' and run_after <= now())
             or (status = 'running' and locked_at < now() - make_interval(secs => $2)))
         order by run_after asc, id asc
         for update skip locked
         limit 1
      )
      returning id::text as id, mlo_user_id, zip, job_type, idempotency_key, payload, status, attempts, max_attempts,
                run_after, locked_at, locked_by, token_budget, tokens_used, cost_cents, last_error`,
    [workerId, staleLockSeconds],
  );
  return claimed.rows[0] ?? null;
}

export type JobOutcome =
  | { status: "succeeded" | "awaiting_approval" | "cancelled"; tokensUsed?: number; costCents?: number }
  | { status: "retry"; error: string; retryInSeconds: number; tokensUsed?: number; costCents?: number }
  | { status: "failed"; error: string; tokensUsed?: number; costCents?: number };

/**
 * Records how a claimed job ended. Only the worker holding the lock can finish it: returns false
 * when the lock was lost (the job was taken back as stale), so a late worker cannot overwrite it.
 * A retry past the last attempt becomes a failure.
 */
export async function finishCerebroJob(db: SqlExecutor, jobId: string, workerId: string, outcome: JobOutcome): Promise<boolean> {
  const retry = outcome.status === "retry";
  const result = await db.query(
    `update cerebro_jobs
        set status = case when $3 then (case when attempts < max_attempts then 'queued' else 'failed' end) else $4 end,
            run_after = case when $3 then now() + make_interval(secs => $5) else run_after end,
            last_error = $6,
            tokens_used = tokens_used + $7,
            cost_cents = cost_cents + $8,
            locked_at = null, locked_by = null, updated_at = now()
      where id = $1::bigint and status = 'running' and locked_by = $2`,
    [
      jobId,
      workerId,
      retry,
      retry ? "queued" : outcome.status,
      retry ? outcome.retryInSeconds : 0,
      "error" in outcome ? outcome.error : null,
      outcome.tokensUsed ?? 0,
      outcome.costCents ?? 0,
    ],
  );
  return result.rowCount === 1;
}

export type SpendKind = "llm_tokens" | "sms";

/**
 * Reserves `amount` of today's (UTC) allowance before spending it: model tokens before a model
 * call, one SMS before a send. Returns false, spending nothing, when it would go over `cap`.
 * One statement, so two workers can never both take the last of the allowance.
 */
export async function reserveDailySpend(
  db: SqlExecutor,
  kind: SpendKind,
  amount: number,
  cap: number,
  day: string = new Date().toISOString().slice(0, 10),
): Promise<boolean> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("amount must be a positive whole number");
  if (!Number.isInteger(cap) || cap < 0) throw new Error("cap must be a whole number of zero or more");
  if (amount > cap) return false;
  const result = await db.query(
    `insert into cerebro_daily_spend (spend_date, kind, cap, used)
     values ($1::date, $2, $3, $4)
     on conflict (spend_date, kind) do update
        set used = cerebro_daily_spend.used + excluded.used, cap = excluded.cap, updated_at = now()
      where cerebro_daily_spend.used + excluded.used <= excluded.cap
     returning used`,
    [day, kind, cap, amount],
  );
  return result.rowCount === 1;
}

/** Appends one line to the audit log. The database refuses any change or removal afterwards. */
export async function appendCerebroAudit(
  db: SqlExecutor,
  entry: { jobId?: string | null; mloUserId: string; event: string; actor: "cerebro:worker" | `user:${string}`; metadata?: Record<string, unknown> },
): Promise<void> {
  await db.query(
    `insert into cerebro_audit_log (job_id, mlo_user_id, event, actor, metadata) values ($1::bigint, $2, $3, $4, $5::jsonb)`,
    [entry.jobId ?? null, entry.mloUserId, entry.event, entry.actor, JSON.stringify(entry.metadata ?? {})],
  );
}
