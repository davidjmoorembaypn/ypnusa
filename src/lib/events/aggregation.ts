import type { SqlClient, SqlExecutor } from "@/lib/persistence/sql-client";
import { COUNTED_EVENTS } from "./types";

/**
 * Daily rollups from the events table: per loan officer, per ZIP code, and subscription revenue.
 *
 * A day is rebuilt as a whole inside one transaction (delete the day's rows, insert them again
 * from events), so running a day twice, or after late events arrived, always ends with the same
 * rows. An upsert alone would leave a stale row behind for a group whose events are gone.
 *
 * "A day" is a calendar day in the reporting time zone (YPN_METRICS_TIMEZONE, UTC by default):
 * an event at 9pm Eastern belongs to that evening's day, not to the next UTC day.
 */

export const AGGREGATION_PIPELINE = "daily_metrics";

/** Any 64-bit number: only one server rebuilds days at a time. */
const AGGREGATION_LOCK_KEY = 7_781_204_612;

/** The half-open range of instants that make up `$1` (a date) in time zone `$2`. */
const DAY_WINDOW = `event_time >= ($1::date::timestamp at time zone $2::text)
       and event_time < (($1::date + 1)::timestamp at time zone $2::text)`;

const USER_SQL = `
insert into user_daily_metrics
  (metric_date, user_id, logins, leads_created, contacts, appointments, applications, funded_loans, ai_interactions)
select $1::date, user_id,
       count(*) filter (where event_type = '${COUNTED_EVENTS.userLogin}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.leadCreated}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.leadContacted}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.appointmentBooked}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.applicationCompleted}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.loanFunded}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.cerebroPrompt}')
from events
where ${DAY_WINDOW}
  and user_id is not null
  and event_type in ('${COUNTED_EVENTS.userLogin}', '${COUNTED_EVENTS.leadCreated}', '${COUNTED_EVENTS.leadContacted}',
                     '${COUNTED_EVENTS.appointmentBooked}', '${COUNTED_EVENTS.applicationCompleted}',
                     '${COUNTED_EVENTS.loanFunded}', '${COUNTED_EVENTS.cerebroPrompt}')
group by user_id`;

const TERRITORY_SQL = `
insert into territory_daily_metrics
  (metric_date, territory_id, views, leads, applications, fundings, funded_amount_cents)
select $1::date, territory_id,
       count(*) filter (where event_type = '${COUNTED_EVENTS.territoryViewed}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.leadCreated}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.applicationCompleted}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.loanFunded}'),
       coalesce(sum(amount_cents) filter (where event_type = '${COUNTED_EVENTS.loanFunded}'), 0)
from events
where ${DAY_WINDOW}
  and territory_id is not null
  and event_type in ('${COUNTED_EVENTS.territoryViewed}', '${COUNTED_EVENTS.leadCreated}',
                     '${COUNTED_EVENTS.applicationCompleted}', '${COUNTED_EVENTS.loanFunded}')
group by territory_id`;

// Only subscription events, and a cancellation takes its price off: summing every event's
// amount would add funded loan amounts and cancelled plans to "MRR change".
const REVENUE_SQL = `
insert into revenue_daily_metrics (metric_date, subscriptions_started, subscriptions_cancelled, mrr_change_cents)
select $1::date,
       count(*) filter (where event_type = '${COUNTED_EVENTS.subscriptionStarted}'),
       count(*) filter (where event_type = '${COUNTED_EVENTS.subscriptionCancelled}'),
       coalesce(sum(amount_cents) filter (where event_type = '${COUNTED_EVENTS.subscriptionStarted}'), 0)
         - coalesce(sum(amount_cents) filter (where event_type = '${COUNTED_EVENTS.subscriptionCancelled}'), 0)
from events
where ${DAY_WINDOW}
  and event_type in ('${COUNTED_EVENTS.subscriptionStarted}', '${COUNTED_EVENTS.subscriptionCancelled}')
having count(*) > 0`;

/** Rebuilds one day's rows in the caller's transaction. `day` is YYYY-MM-DD. */
export async function rebuildDay(tx: SqlExecutor, day: string, timeZone: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Not a date: ${day}`);
  for (const table of ["user_daily_metrics", "territory_daily_metrics", "revenue_daily_metrics"]) {
    await tx.query(`delete from ${table} where metric_date = $1::date`, [day]);
  }
  await tx.query(USER_SQL, [day, timeZone]);
  await tx.query(TERRITORY_SQL, [day, timeZone]);
  await tx.query(REVENUE_SQL, [day, timeZone]);
}

export interface AggregationOptions {
  /** An IANA time zone name. Default UTC. */
  timeZone?: string;
  /**
   * Days before the last processed day that are rebuilt on every run, to pick up events
   * recorded late (a retried webhook, a server that was down). Default 2.
   */
  lookbackDays?: number;
  /** The most days one run rebuilds, so a first run over a long history cannot hold the database. Default 45. */
  maxDays?: number;
  /** The moment "today" is read from. Defaults to the database's clock. For tests. */
  now?: Date;
}

export interface AggregationResult {
  /** False when another server was already running the rollups: nothing was done. */
  ran: boolean;
  days: string[];
  /** The last complete day now processed. Null when there are no events yet. */
  through: string | null;
}

/**
 * Rebuilds every day that needs it, up to yesterday (today is not finished yet), and moves the
 * watermark. Safe to call from several servers at once and as often as you like.
 */
export async function runAggregation(client: SqlClient, options: AggregationOptions = {}): Promise<AggregationResult> {
  const timeZone = options.timeZone ?? "UTC";
  const maxDays = Math.max(1, Math.floor(options.maxDays ?? 45));
  // A run always reaches at least one day past the watermark. With a lookback as long as the
  // batch, every run would rebuild the same old days and the watermark would never move.
  const lookbackDays = Math.min(Math.max(0, Math.floor(options.lookbackDays ?? 2)), maxDays - 1);

  const plan = await client.query<{ yesterday: string; first_day: string | null; last_done: string | null }>(
    `select ((coalesce($3::timestamptz, now()) at time zone $1::text)::date - 1)::text as yesterday,
            (select (min(event_time) at time zone $1::text)::date::text from events) as first_day,
            (select last_processed_date::text from aggregation_state where pipeline = $2::text) as last_done`,
    [timeZone, AGGREGATION_PIPELINE, options.now ? options.now.toISOString() : null],
  );
  const { yesterday, first_day: firstDay, last_done: lastDone } = plan.rows[0];
  if (!firstDay || firstDay > yesterday) return { ran: true, days: [], through: lastDone };

  // Start at the first day never processed, pulled back by the lookback, but never before the first event.
  let start = lastDone ? addDays(lastDone, 1 - lookbackDays) : firstDay;
  if (start < firstDay) start = firstDay;
  if (start > yesterday) start = yesterday;
  const days: string[] = [];
  for (let day = start; day <= yesterday && days.length < maxDays; day = addDays(day, 1)) days.push(day);

  // One day per transaction: a failure keeps the days already done, and no lock is held for long.
  const done: string[] = [];
  for (const day of days) {
    const ran = await client.transaction(async (tx) => {
      const lock = await tx.query<{ locked: boolean }>("select pg_try_advisory_xact_lock($1) as locked", [AGGREGATION_LOCK_KEY]);
      if (!lock.rows[0].locked) return false;
      await rebuildDay(tx, day, timeZone);
      // Never moves backwards: a lookback day finishing does not undo a later day.
      await tx.query(
        `insert into aggregation_state (pipeline, last_processed_date) values ($1::text, $2::date)
         on conflict (pipeline) do update
           set last_processed_date = greatest(aggregation_state.last_processed_date, excluded.last_processed_date),
               updated_at = now()`,
        [AGGREGATION_PIPELINE, day],
      );
      return true;
    });
    if (!ran) return { ran: false, days: done, through: done.at(-1) ?? lastDone };
    done.push(day);
  }
  const through = [lastDone, done.at(-1)].filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
  return { ran: true, days: done, through };
}

/** Calendar arithmetic on a YYYY-MM-DD string (no time zone involved). */
export function addDays(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + count)).toISOString().slice(0, 10);
}
