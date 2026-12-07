import type { SqlClient } from "./sql-client";

/**
 * PostgreSQL schema for Phase 1 of the move off the single data file: paid subscriptions and the
 * exclusive ZIP code ledger. Each entry runs once, in order, and is recorded in
 * `schema_migrations`. Never edit an entry that has shipped: add a new one.
 *
 * The older `migrations/001-003*.sql` files are an earlier draft of the whole schema. They have
 * never been applied anywhere and are not applied here: their `revenue_subscriptions` points at a
 * `loan_officers` table that stays in the data file until Phase 2.
 */
export interface SchemaMigration {
  version: string;
  sql: string;
}

export const SCHEMA_MIGRATIONS: SchemaMigration[] = [
  {
    version: "0001_subscriptions_and_zip_claims",
    sql: `
-- Lets one constraint say "the same ZIP code, a different holder" (see zip_claims below).
create extension if not exists btree_gist;

-- One row per plan a loan officer holds. A faithful copy of RevenueSubscriptionRecord:
-- every field of the record has a column, so a row converts back to the record with nothing lost.
create table revenue_subscriptions (
  id                           text primary key,
  created_at                   timestamptz not null,
  started_at                   timestamptz not null,
  tier                         text not null,
  status                       text not null check (status in ('trialing', 'active', 'cancelled')),
  source                       text not null check (source in ('seed', 'demo_request', 'admin_adjustment', 'stripe_webhook')),
  owner_lo_id                  text,
  owner_email                  text,
  company                      text,
  claimed_zips                 text[] not null default '{}',
  county_territories           text[],
  monthly_price_cents          integer,
  lifetime_months              integer,
  attributed_demo_request_ids  text[],
  stripe_customer_id           text,
  stripe_subscription_id       text,
  last_stripe_event_id         text,
  last_stripe_event_created_at bigint,
  pending_zip                  text,
  expires_at                   timestamptz,
  stripe_payment_intent_id     text,
  zip_lock_conflict_zip        text,
  zip_lock_conflict_at         timestamptz,
  addon                        text check (addon in ('extra_zip')),
  updated_at                   timestamptz not null default now(),
  constraint revenue_subscriptions_conflict_pair
    check ((zip_lock_conflict_zip is null) = (zip_lock_conflict_at is null))
);

-- The Stripe webhook looks a plan up by its Stripe subscription id on every event.
-- Not unique yet: the data file never enforced it. A later migration makes it unique once the
-- parity report shows no duplicates.
create index revenue_subscriptions_stripe_subscription on revenue_subscriptions (stripe_subscription_id);
create index revenue_subscriptions_stripe_customer on revenue_subscriptions (stripe_customer_id);
create index revenue_subscriptions_owner_email on revenue_subscriptions (lower(owner_email));
create index revenue_subscriptions_owner_lo on revenue_subscriptions (owner_lo_id);

-- The exclusive ZIP code ledger. One row per (ZIP code, plan) claim; a released claim keeps its
-- row as history. A claim is live while released_at is null and expires_at is in the future.
create table zip_claims (
  id              bigint generated always as identity primary key,
  zip             text not null check (zip ~ '^[0-9]{5}$'),
  subscription_id text not null references revenue_subscriptions (id) on delete cascade,
  -- Who holds the ZIP code: the Stripe customer, or the plan itself when it has no customer.
  holder_key      text not null,
  source          text not null check (source in ('seed', 'demo_request', 'admin_adjustment', 'stripe_webhook')),
  claimed_at      timestamptz not null default now(),
  -- Copy of the plan's prepaid end date (5-year plans). Null: held until the plan is cancelled.
  expires_at      timestamptz,
  released_at     timestamptz,
  release_reason  text check (release_reason in ('cancelled', 'expired', 'removed')),
  constraint zip_claims_release_pair check ((released_at is null) = (release_reason is null)),
  -- The business rule, enforced by the database: a ZIP code can have several live claims only
  -- when they all belong to the same holder (a customer replacing one plan with another).
  -- Two different holders can never both hold it, whatever the application does.
  constraint zip_claims_one_holder_per_zip
    exclude using gist (zip with =, holder_key with <>) where (released_at is null)
);

create unique index zip_claims_live_per_subscription on zip_claims (zip, subscription_id) where released_at is null;
create index zip_claims_live_zip on zip_claims (zip) where released_at is null;
create index zip_claims_subscription on zip_claims (subscription_id);

-- Small facts about the move itself. 'authority' records which store last decided subscription
-- writes ('json' or 'postgres'), so a switch in either direction first copies everything from
-- the store that was in charge. No row means 'json'.
create table persistence_state (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
`,
  },
  {
    version: "0002_event_pipeline",
    sql: `
-- The event pipeline (see docs/EVENT_PIPELINE.md and src/lib/events). Nothing writes to these
-- tables until a caller records an event, and nothing reads them until YPN_EVENT_WORKERS is set.

-- Every recorded event, one month per partition so an old month is removed by dropping its table
-- instead of deleting rows. Ids are text because every id in the app is text.
create table events (
  id              uuid not null,
  idempotency_key text not null,
  event_type      text not null,
  event_time      timestamptz not null,
  user_id         text,
  account_id      text,
  entity_type     text,
  entity_id       text,
  -- The ZIP code the event belongs to, when it has one.
  territory_id    text,
  source          text not null,
  -- Money as a typed column, so reports never cast free-form JSON.
  amount_cents    bigint,
  payload         jsonb not null default '{}',
  recorded_at     timestamptz not null default now(),
  -- A partitioned table's primary key must include the partition column.
  primary key (id, event_time)
) partition by range (event_time);

-- Catches an event whose month has no partition yet, so recording an event can never fail for
-- that reason. Month partitions are created ahead of time by the maintenance worker, which also
-- moves any rows waiting here into their month.
create table events_default partition of events default;

create index events_event_time on events (event_time);
create index events_user_time on events (user_id, event_time) where user_id is not null;
create index events_territory_time on events (territory_id, event_time) where territory_id is not null;

-- One row per idempotency key, in a table that is NOT partitioned. A unique index on the
-- partitioned table would have to include event_time, and would then let the same key in twice
-- under two different times. This table is what makes "record this at most once" true.
create table event_keys (
  idempotency_key text primary key,
  event_id        uuid not null,
  event_time      timestamptz not null
);

-- Keys arrive in time order, so a block-range index stays tiny, costs almost nothing on insert,
-- and lets the keep period remove old keys without reading the whole table.
create index event_keys_event_time on event_keys using brin (event_time);

-- The transactional outbox: written in the same statement as the event, read by the outbox
-- worker, which publishes each row and marks it. A row is delivered at least once.
create table event_outbox (
  id              bigint generated always as identity primary key,
  event_id        uuid not null unique,
  event_type      text not null,
  event_time      timestamptz not null,
  -- Exactly what is published, so delivery never depends on the events table still holding the row.
  envelope        jsonb not null,
  status          text not null default 'pending' check (status in ('pending', 'processing', 'processed', 'dead')),
  attempt_count   integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  locked_at       timestamptz,
  locked_by       text,
  last_error      text,
  created_at      timestamptz not null default now(),
  processed_at    timestamptz,
  constraint event_outbox_lock_pair check ((status = 'processing') = (locked_at is not null))
);

-- What the worker's claim reads: rows that are due, oldest first.
create index event_outbox_due on event_outbox (next_attempt_at, id) where status = 'pending';
-- Finding claims left behind by a worker that stopped.
create index event_outbox_processing on event_outbox (locked_at) where status = 'processing';
-- Removing delivered rows after the keep period.
create index event_outbox_processed on event_outbox (processed_at) where status = 'processed';
-- "Has every event of this month been delivered?" (asked before a month is dropped) and the queue counts.
create index event_outbox_undelivered on event_outbox (event_time) where status <> 'processed';

-- Daily totals, rebuilt from events by the metrics worker. A day is replaced as a whole, so
-- running the same day again always gives the same rows.
create table user_daily_metrics (
  metric_date     date not null,
  user_id         text not null,
  logins          integer not null default 0,
  leads_created   integer not null default 0,
  contacts        integer not null default 0,
  appointments    integer not null default 0,
  applications    integer not null default 0,
  funded_loans    integer not null default 0,
  ai_interactions integer not null default 0,
  updated_at      timestamptz not null default now(),
  primary key (metric_date, user_id)
);

create table territory_daily_metrics (
  metric_date         date not null,
  territory_id        text not null,
  views               integer not null default 0,
  leads               integer not null default 0,
  applications        integer not null default 0,
  fundings            integer not null default 0,
  funded_amount_cents bigint not null default 0,
  updated_at          timestamptz not null default now(),
  primary key (metric_date, territory_id)
);

create table revenue_daily_metrics (
  metric_date             date primary key,
  subscriptions_started   integer not null default 0,
  subscriptions_cancelled integer not null default 0,
  -- Monthly price of plans started that day minus plans cancelled that day.
  mrr_change_cents        bigint not null default 0,
  updated_at              timestamptz not null default now()
);

-- The last day each rollup has fully processed.
create table aggregation_state (
  pipeline            text primary key,
  last_processed_date date not null,
  updated_at          timestamptz not null default now()
);
`,
  },
];

/** Any 64-bit number: every app instance uses the same one so only one migrates at a time. */
const MIGRATION_LOCK_KEY = 7_781_204_611;

/**
 * Applies every migration that has not run yet and returns the versions it applied.
 * Safe to call on every start and from several instances at once.
 */
export async function runSchemaMigrations(
  client: SqlClient,
  migrations: SchemaMigration[] = SCHEMA_MIGRATIONS,
): Promise<string[]> {
  // Under the same lock as the migrations, so two servers starting together cannot collide
  // creating this table ("create table if not exists" is not safe against itself in parallel).
  await client.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);
    await tx.exec(
      "create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now())",
    );
  });
  const applied: string[] = [];
  for (const migration of migrations) {
    const ran = await client.transaction(async (tx) => {
      await tx.query("select pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);
      const existing = await tx.query("select 1 from schema_migrations where version = $1", [migration.version]);
      if (existing.rows.length > 0) return false;
      await tx.exec(migration.sql);
      await tx.query("insert into schema_migrations (version) values ($1)", [migration.version]);
      return true;
    });
    if (ran) applied.push(migration.version);
  }
  return applied;
}
