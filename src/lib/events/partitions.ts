import type { SqlClient } from "@/lib/persistence/sql-client";

/**
 * Month partitions of the events table: created ahead of time, and dropped once they are older
 * than the keep period AND every event in them has been delivered to the event bus.
 *
 * Partition names and bounds are built here from numbers only (a year and a month), never from
 * input, because table names cannot be passed as query parameters.
 */

export interface EventPartition {
  name: string;
  /** The month, counted from year 0 (year * 12 + month), so months compare as numbers. */
  index: number;
  /** First instant of the month, UTC. */
  from: string;
  /** First instant of the next month, UTC. */
  to: string;
}

const monthIndex = (date: Date): number => date.getUTCFullYear() * 12 + date.getUTCMonth();

export function partitionFor(index: number): EventPartition {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const pad = (value: number) => String(value).padStart(2, "0");
  const next = index + 1;
  return {
    name: `events_y${year}m${pad(month)}`,
    index,
    from: `${year}-${pad(month)}-01 00:00:00+00`,
    to: `${Math.floor(next / 12)}-${pad((next % 12) + 1)}-01 00:00:00+00`,
  };
}

const PARTITION_NAME = /^events_y(\d{4})m(\d{2})$/;

/** Schema changes wait this long for a lock and then give up, instead of queueing in front of every writer. */
const LOCK_TIMEOUT = "set local lock_timeout = '5s'";

/** The month partitions that exist, oldest first. */
export async function listEventPartitions(client: SqlClient): Promise<EventPartition[]> {
  const { rows } = await client.query<{ name: string }>(
    `select child.relname as name
     from pg_inherits
     join pg_class parent on parent.oid = pg_inherits.inhparent
     join pg_class child on child.oid = pg_inherits.inhrelid
     join pg_namespace on pg_namespace.oid = parent.relnamespace
     where parent.relname = 'events' and pg_namespace.nspname = current_schema()`,
  );
  return rows
    .map((row) => PARTITION_NAME.exec(row.name))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => partitionFor(Number(match[1]) * 12 + Number(match[2]) - 1))
    .sort((a, b) => a.index - b.index);
}

/**
 * Creates the partition for the current month and the next `monthsAhead` months, where missing.
 * Returns the names it created. Safe from several servers at once.
 *
 * Events recorded while their month had no partition wait in `events_default`. PostgreSQL
 * refuses to create a partition whose range has rows waiting there, so those rows are moved
 * into the new partition in the same transaction.
 */
export async function ensureEventPartitions(client: SqlClient, options: { monthsAhead?: number; now?: Date } = {}): Promise<string[]> {
  const first = monthIndex(options.now ?? new Date());
  const monthsAhead = Math.max(0, Math.min(24, options.monthsAhead ?? 3));
  const existing = new Set((await listEventPartitions(client)).map((partition) => partition.name));
  const created: string[] = [];
  for (let index = first; index <= first + monthsAhead; index += 1) {
    const partition = partitionFor(index);
    if (existing.has(partition.name)) continue;
    if (await createPartition(client, partition)) created.push(partition.name);
  }
  return created;
}

async function createPartition(client: SqlClient, partition: EventPartition): Promise<boolean> {
  const { name, from, to } = partition;
  return client.transaction(async (tx) => {
    await tx.exec(LOCK_TIMEOUT);
    // Creating a partition locks the default partition anyway. Taking that lock first means
    // "is it there?" and "are rows waiting?" are answered with no other writer in between.
    await tx.exec("lock table events_default in access exclusive mode");
    const exists = await tx.query(
      "select 1 from pg_class join pg_namespace on pg_namespace.oid = pg_class.relnamespace where relname = $1 and nspname = current_schema()",
      [name],
    );
    if (exists.rows.length > 0) return false;

    const waiting = await tx.query("select 1 from events_default where event_time >= $1::timestamptz and event_time < $2::timestamptz limit 1", [
      from,
      to,
    ]);
    if (waiting.rows.length === 0) {
      await tx.exec(`create table ${name} partition of events for values from ('${from}') to ('${to}')`);
      return true;
    }
    // Build the month as a plain table, move the waiting rows in, then attach it. The check
    // constraint lets PostgreSQL attach without scanning the table again.
    await tx.exec(`create table ${name} (like events including defaults including constraints)`);
    await tx.exec(`alter table ${name} add constraint ${name}_range check (event_time >= '${from}' and event_time < '${to}')`);
    await tx.exec(
      `with moved as (
         delete from events_default where event_time >= '${from}' and event_time < '${to}' returning *
       )
       insert into ${name} select * from moved`,
    );
    await tx.exec(`alter table events attach partition ${name} for values from ('${from}') to ('${to}')`);
    await tx.exec(`alter table ${name} drop constraint ${name}_range`);
    return true;
  });
}

export interface RetentionResult {
  dropped: string[];
  /** Old enough to drop, but kept because events in them have not been delivered yet. */
  held: Array<{ name: string; undelivered: number }>;
}

/**
 * Drops month partitions older than the keep period: the current month and the `retainMonths`
 * months before it are kept.
 *
 * A month is dropped only when no event in it is still waiting in the outbox (pending, being
 * sent, or dead). Delivery to the event bus is what puts an event in the S3 archive, so "nothing
 * undelivered" is the evidence that the archive holds the whole month. An event recorded into
 * the month while it is being dropped is not lost either: its outbox row carries the full
 * envelope and is still delivered.
 */
export async function dropExpiredPartitions(client: SqlClient, options: { retainMonths: number; now?: Date }): Promise<RetentionResult> {
  const retainMonths = Math.max(1, Math.floor(options.retainMonths));
  const oldestKept = partitionFor(monthIndex(options.now ?? new Date()) - retainMonths);
  const result: RetentionResult = { dropped: [], held: [] };

  for (const partition of await listEventPartitions(client)) {
    if (partition.index >= oldestKept.index) continue;
    const dropped = await client.transaction(async (tx) => {
      await tx.exec(LOCK_TIMEOUT);
      const undelivered = await tx.query<{ count: string }>(
        "select count(*) as count from event_outbox where status <> 'processed' and event_time >= $1::timestamptz and event_time < $2::timestamptz",
        [partition.from, partition.to],
      );
      const count = Number(undelivered.rows[0].count);
      if (count > 0) {
        result.held.push({ name: partition.name, undelivered: count });
        return false;
      }
      await tx.exec(`drop table ${partition.name}`);
      return true;
    });
    if (dropped) result.dropped.push(partition.name);
  }

  // Events recorded for a month that was already dropped wait in the default partition. Once
  // delivered, they are past the keep period too.
  await client.query(
    `delete from events_default e
     where e.event_time < $1::timestamptz
       and not exists (select 1 from event_outbox o where o.event_id = e.id and o.status <> 'processed')`,
    [oldestKept.from],
  );
  await purgeExpiredKeys(client, oldestKept.from);
  return result;
}

/**
 * Removes idempotency keys older than the keep period, a few thousand at a time so no statement
 * runs long. A key is only needed while its event could still be recorded a second time, and a
 * key whose event is still waiting to be delivered is left alone.
 */
async function purgeExpiredKeys(client: SqlClient, before: string, batchSize = 5000): Promise<number> {
  let removed = 0;
  for (let pass = 0; pass < 400; pass += 1) {
    const { rowCount } = await client.query(
      `delete from event_keys
       where idempotency_key in (
         select k.idempotency_key
         from event_keys k
         where k.event_time < $1::timestamptz
           and not exists (select 1 from event_outbox o where o.event_id = k.event_id and o.status <> 'processed')
         limit $2::int
       )`,
      [before, batchSize],
    );
    removed += rowCount;
    if (rowCount < batchSize) break;
  }
  return removed;
}
