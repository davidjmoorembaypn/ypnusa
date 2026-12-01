import type { SqlExecutor } from "@/lib/persistence/sql-client";
import type { EventEnvelope, EventPublisher, OutboxMessage } from "./types";

/**
 * The outbox processor's database side.
 *
 * Several workers can run at once (several servers, or several loops). `for update skip locked`
 * is what keeps them apart: a worker locks the rows it picks and every other worker steps over
 * them instead of waiting, so no two workers claim the same row and none blocks another.
 *
 * Delivery is at least once, not exactly once. A worker can publish a row and stop before
 * marking it, and the row is then published again. Consumers de-duplicate on the event id.
 * Rows are published roughly oldest first, but with more than one worker the order across
 * batches is not guaranteed.
 */

export interface RetryPolicy {
  /** A row that has failed this many times stops being retried and is kept as 'dead'. */
  maxAttempts: number;
  /** Wait after the first failure. Doubles with each further failure. */
  baseDelaySeconds: number;
  /** The longest wait between two attempts. */
  maxDelaySeconds: number;
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = { maxAttempts: 8, baseDelaySeconds: 30, maxDelaySeconds: 3600 };

interface ClaimedRow {
  id: string;
  event_id: string;
  event_type: string;
  event_time: string;
  envelope: EventEnvelope | string;
  attempt_count: number;
}

/**
 * Claims up to `limit` due rows for this worker and returns them. One statement, so the pick and
 * the claim cannot be separated: by the time the row locks are released the rows already say
 * 'processing', and no later claim can pick them.
 */
export async function claimOutboxBatch(db: SqlExecutor, workerId: string, limit: number): Promise<OutboxMessage[]> {
  const { rows } = await db.query<ClaimedRow>(
    `with next_batch as (
       select id
       from event_outbox
       where status = 'pending' and next_attempt_at <= now()
       order by next_attempt_at, id
       limit $1::int
       for update skip locked
     )
     update event_outbox o
     set status = 'processing', locked_at = now(), locked_by = $2::text, attempt_count = o.attempt_count + 1
     from next_batch
     where o.id = next_batch.id
     returning o.id::text as id, o.event_id::text as event_id, o.event_type,
               to_char(o.event_time at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as event_time,
               o.envelope, o.attempt_count`,
    [Math.max(1, Math.floor(limit)), workerId],
  );
  return rows
    .map((row) => ({
      id: row.id,
      eventId: row.event_id,
      eventType: row.event_type,
      eventTime: row.event_time,
      envelope: (typeof row.envelope === "string" ? JSON.parse(row.envelope) : row.envelope) as EventEnvelope,
      attemptCount: Number(row.attempt_count),
    }))
    .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

/**
 * Marks rows as delivered. Only rows this worker still holds: if its claim was taken back as
 * stuck and another worker has the row now, that worker's result is the one that counts.
 */
export async function markPublished(db: SqlExecutor, workerId: string, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const { rowCount } = await db.query(
    `update event_outbox
     set status = 'processed', processed_at = now(), locked_at = null, locked_by = null, last_error = null
     where id = any($1::bigint[]) and status = 'processing' and locked_by = $2::text`,
    [ids, workerId],
  );
  return rowCount;
}

/**
 * Puts a failed row back for a later attempt, waiting twice as long after each failure, or keeps
 * it as 'dead' once it has used all its attempts. Returns the row's new status, or null when this
 * worker no longer held it.
 */
export async function markFailed(
  db: SqlExecutor,
  workerId: string,
  id: string,
  error: string,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
): Promise<"pending" | "dead" | null> {
  const { rows } = await db.query<{ status: "pending" | "dead" }>(
    `update event_outbox
     set status = case when attempt_count >= $3::int then 'dead' else 'pending' end,
         next_attempt_at = now() + make_interval(secs => least($5::double precision, $4::double precision * power(2, attempt_count - 1))),
         locked_at = null, locked_by = null, last_error = $6::text
     where id = $1::bigint and status = 'processing' and locked_by = $2::text
     returning status`,
    [id, workerId, policy.maxAttempts, policy.baseDelaySeconds, policy.maxDelaySeconds, error.slice(0, 200)],
  );
  return rows[0]?.status ?? null;
}

/**
 * Takes back claims whose worker stopped (a crash, a restart) so the rows are published after
 * all. A row that keeps taking its worker down is not retried forever: after its last attempt it
 * is kept as 'dead'.
 */
export async function releaseStuckClaims(
  db: SqlExecutor,
  olderThanSeconds: number,
  policy: RetryPolicy = DEFAULT_RETRY_POLICY,
): Promise<number> {
  const { rowCount } = await db.query(
    `update event_outbox
     set status = case when attempt_count >= $2::int then 'dead' else 'pending' end,
         locked_at = null, locked_by = null,
         last_error = coalesce(last_error, 'claim_abandoned')
     where status = 'processing' and locked_at < now() - make_interval(secs => $1::double precision)`,
    [olderThanSeconds, policy.maxAttempts],
  );
  return rowCount;
}

/** Replay: gives every 'dead' row a fresh set of attempts, starting now. Returns how many. */
export async function requeueDead(db: SqlExecutor): Promise<number> {
  const { rowCount } = await db.query(
    "update event_outbox set status = 'pending', attempt_count = 0, next_attempt_at = now() where status = 'dead'",
  );
  return rowCount;
}

/** Removes delivered rows older than the keep period, a few thousand at a time. Never an undelivered row. */
export async function purgeDelivered(db: SqlExecutor, olderThanDays: number, batchSize = 5000): Promise<number> {
  let removed = 0;
  for (let pass = 0; pass < 200; pass += 1) {
    const { rowCount } = await db.query(
      `delete from event_outbox
       where id in (
         select id from event_outbox
         where status = 'processed' and processed_at < now() - make_interval(days => $1::int)
         limit $2::int
       )`,
      [olderThanDays, batchSize],
    );
    removed += rowCount;
    if (rowCount < batchSize) break;
  }
  return removed;
}

export interface OutboxStats {
  pending: number;
  processing: number;
  dead: number;
  /** Age of the oldest row still waiting. Null when nothing waits. */
  oldestPendingSeconds: number | null;
}

export async function outboxStats(db: SqlExecutor): Promise<OutboxStats> {
  const { rows } = await db.query<{ pending: string; processing: string; dead: string; oldest: string | null }>(
    `select count(*) filter (where status = 'pending') as pending,
            count(*) filter (where status = 'processing') as processing,
            count(*) filter (where status = 'dead') as dead,
            extract(epoch from now() - min(created_at) filter (where status = 'pending')) as oldest
     from event_outbox
     where status <> 'processed'`,
  );
  const row = rows[0];
  return {
    pending: Number(row.pending),
    processing: Number(row.processing),
    dead: Number(row.dead),
    oldestPendingSeconds: row.oldest === null ? null : Math.max(0, Math.round(Number(row.oldest))),
  };
}

export interface OutboxPassResult {
  claimed: number;
  published: number;
  retried: number;
  dead: number;
}

/**
 * One pass of the outbox worker: claim a batch, publish it, mark every row by its own result.
 * A failure of one row never loses the others, and a publisher that throws fails the whole
 * batch back into the queue rather than leaving it claimed.
 */
export async function processOutboxOnce(
  db: SqlExecutor,
  publisher: EventPublisher,
  options: { workerId: string; batchSize?: number; retry?: RetryPolicy },
): Promise<OutboxPassResult> {
  const retry = options.retry ?? DEFAULT_RETRY_POLICY;
  const batch = await claimOutboxBatch(db, options.workerId, options.batchSize ?? 50);
  const result: OutboxPassResult = { claimed: batch.length, published: 0, retried: 0, dead: 0 };
  if (batch.length === 0) return result;

  const outcomes = new Map<string, { ok: boolean; error?: string }>();
  try {
    for (const outcome of await publisher.publish(batch)) outcomes.set(outcome.id, outcome);
  } catch (error) {
    const name = error instanceof Error ? error.name : "publish_failed";
    for (const message of batch) outcomes.set(message.id, { ok: false, error: name });
  }

  const delivered = batch.filter((message) => outcomes.get(message.id)?.ok).map((message) => message.id);
  result.published = await markPublished(db, options.workerId, delivered);
  for (const message of batch) {
    const outcome = outcomes.get(message.id);
    if (outcome?.ok) continue;
    // A message the publisher gave no answer for is treated as failed, never as delivered.
    const status = await markFailed(db, options.workerId, message.id, outcome?.error ?? "no_result", retry);
    if (status === "dead") result.dead += 1;
    else if (status === "pending") result.retried += 1;
  }
  return result;
}
