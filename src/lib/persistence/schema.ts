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
  {
    version: "0003_cerebro_jobs",
    sql: `
-- Cerebro Phase 1: a background job queue, hard daily spend caps and an append-only audit log.
-- New tables only; nothing existing is changed. Ids are text like every other id in the app
-- (loan officers, users and leads still live in the data file, so there is nothing to point a
-- foreign key at yet). Drafts that need an officer's OK keep using the existing approval queue.
create table cerebro_jobs (
  id              bigint generated always as identity primary key,
  mlo_user_id     text not null,
  zip             text check (zip ~ '^[0-9]{5}$'),
  job_type        text not null check (job_type in (
                    'lead_triage', 'doc_checklist_nudge', 'weekly_market_digest',
                    'outbound_sms_draft', 'outbound_email_draft')),
  -- e.g. 'lead_triage:<lead id>:v1'. Queuing the same key twice keeps the first job.
  idempotency_key text not null unique,
  payload         jsonb not null default '{}',
  status          text not null default 'queued' check (status in (
                    'queued', 'running', 'awaiting_approval', 'succeeded', 'failed', 'cancelled')),
  attempts        int not null default 0 check (attempts >= 0),
  max_attempts    int not null default 3 check (max_attempts between 1 and 10),
  run_after       timestamptz not null default now(),
  locked_at       timestamptz,
  locked_by       text,
  -- Hard per-job ceiling on model tokens; the daily caps below sit on top of it.
  token_budget    int not null default 4000 check (token_budget between 0 and 50000),
  tokens_used     int not null default 0 check (tokens_used >= 0),
  cost_cents      int not null default 0 check (cost_cents >= 0),
  last_error      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- A running job always says who holds it and since when (stale locks are taken back).
  constraint cerebro_jobs_running_is_locked
    check (status <> 'running' or (locked_at is not null and locked_by is not null))
);

create index cerebro_jobs_due on cerebro_jobs (run_after) where status = 'queued';
create index cerebro_jobs_running on cerebro_jobs (locked_at) where status = 'running';
create index cerebro_jobs_officer on cerebro_jobs (mlo_user_id, created_at desc);

-- One row per day and kind. The database itself refuses to go over the cap (used <= cap),
-- so a restart, a second server or a bug cannot overspend.
create table cerebro_daily_spend (
  spend_date date not null,
  kind       text not null check (kind in ('llm_tokens', 'sms')),
  cap        bigint not null check (cap >= 0),
  used       bigint not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key (spend_date, kind),
  constraint cerebro_daily_spend_within_cap check (used <= cap)
);

-- Every claim, draft, decision and send. Rows can be added, never changed or removed.
create table cerebro_audit_log (
  id          bigint generated always as identity primary key,
  job_id      bigint references cerebro_jobs (id) on delete restrict,
  mlo_user_id text not null,
  event       text not null,
  actor       text not null check (actor = 'cerebro:worker' or actor ~ '^user:.+'),
  metadata    jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

create index cerebro_audit_log_job on cerebro_audit_log (job_id) where job_id is not null;
create index cerebro_audit_log_officer on cerebro_audit_log (mlo_user_id, created_at desc);

create or replace function cerebro_audit_log_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'cerebro_audit_log is append-only';
end
$$;

create trigger cerebro_audit_log_no_change
  before update or delete on cerebro_audit_log
  for each row execute function cerebro_audit_log_append_only();

create trigger cerebro_audit_log_no_truncate
  before truncate on cerebro_audit_log
  for each statement execute function cerebro_audit_log_append_only();
`,
  },
  {
    version: "0004_cerebro_compliance",
    sql: `
-- Cerebro's compliance records: one audit log (extended from 0003, not a second one), send leases,
-- text consent, the number-level STOP list, and the clean-up rules. See docs/CEREBRO_COMPLIANCE.md.
-- New tables, plus new columns on the audit log. No row of any existing table is changed.
--
-- A phone number is never stored here, only a keyed hash of it ('v1:' or 'v2:' and 64 hex digits),
-- and the checks below refuse anything else.

-- 1. The audit log also records opt-outs and gate decisions, which belong to no one loan officer.
alter table cerebro_audit_log alter column mlo_user_id drop not null;
alter table cerebro_audit_log drop constraint cerebro_audit_log_actor_check;
alter table cerebro_audit_log add constraint cerebro_audit_log_actor_check
  check (actor in ('cerebro:worker', 'cerebro:gate', 'cerebro:replay', 'cerebro:retention', 'cerebro:sync', 'webhook:twilio') or actor ~ '^user:.+');
alter table cerebro_audit_log
  add column event_ref      text,
  add column phone_hash     text check (phone_hash ~ '^v[0-9]+:[0-9a-f]{64}$'),
  add column decision       text,
  add column severity       text check (severity in ('P1', 'P2', 'P3')),
  add column policy_version text,
  add column payload_hash   text check (payload_hash ~ '^[0-9a-f]{64}$');
create index cerebro_audit_log_event_ref on cerebro_audit_log (event_ref) where event_ref is not null;
create index cerebro_audit_log_phone on cerebro_audit_log (phone_hash, created_at desc) where phone_hash is not null;
create index cerebro_audit_log_created on cerebro_audit_log using brin (created_at);

-- Lines can be added, never changed or removed. Replaces 0003's trigger with one named function.
create or replace function prevent_audit_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'cerebro_audit_log is append-only: % refused', tg_op using errcode = 'restrict_violation';
end
$$;
drop trigger cerebro_audit_log_no_change on cerebro_audit_log;
drop trigger cerebro_audit_log_no_truncate on cerebro_audit_log;
drop function cerebro_audit_log_append_only();
create trigger trg_cerebro_audit_no_update
  before update or delete on cerebro_audit_log
  for each row execute function prevent_audit_mutation();
create trigger trg_cerebro_audit_no_truncate
  before truncate on cerebro_audit_log
  for each statement execute function prevent_audit_mutation();

-- 2. One row per message Cerebro may send. Whoever holds the lease is the only one who may send it.
create table cerebro_dispatch_leases (
  id                  bigint generated always as identity primary key,
  event_id            text not null,
  tenant_id           text not null,
  channel             text not null check (channel in ('sms', 'email', 'gbp', 'schema', 'crm')),
  phone_hash          text check (phone_hash ~ '^v[0-9]+:[0-9a-f]{64}$'),
  payload_hash        text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  policy_version      text not null,
  status              text not null default 'PENDING' check (status in (
                        'PENDING', 'IN_FLIGHT', 'SENT', 'FAILED', 'BLOCKED', 'QUARANTINED', 'CANCELLED')),
  severity            text check (severity in ('P1', 'P2', 'P3')),
  reason              text,
  lease_owner         text,
  lease_expires_at    timestamptz,
  -- Goes up each time the lease is taken. A holder that lost its lease has an old number and is refused.
  attempt             integer not null default 0 check (attempt >= 0),
  provider_message_id text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  finished_at         timestamptz,
  constraint cerebro_dispatch_leases_one_per_event unique (tenant_id, event_id, channel),
  constraint cerebro_dispatch_leases_sms_has_hash check (channel <> 'sms' or phone_hash is not null),
  constraint cerebro_dispatch_leases_in_flight_is_held
    check ((status = 'IN_FLIGHT') = (lease_owner is not null and lease_expires_at is not null)),
  constraint cerebro_dispatch_leases_quarantine_has_severity check ((status = 'QUARANTINED') = (severity is not null)),
  constraint cerebro_dispatch_leases_finished
    check ((status in ('SENT', 'FAILED', 'BLOCKED', 'CANCELLED')) = (finished_at is not null))
);
create index cerebro_dispatch_leases_expiring on cerebro_dispatch_leases (lease_expires_at) where status = 'IN_FLIGHT';
create index cerebro_dispatch_leases_replay on cerebro_dispatch_leases (id) where status = 'QUARANTINED' and severity in ('P2', 'P3');
create index cerebro_dispatch_leases_waiting_phone on cerebro_dispatch_leases (phone_hash) where status in ('PENDING', 'QUARANTINED');
create index cerebro_dispatch_leases_finished_at on cerebro_dispatch_leases (finished_at) where finished_at is not null;
create index cerebro_dispatch_leases_tenant on cerebro_dispatch_leases (tenant_id, updated_at desc);

-- A message that went out stays recorded as sent, and a lease is removed only once it is over and 90 days old.
create or replace function protect_dispatch_lease() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'SENT' then
      raise exception 'cerebro_dispatch_leases: a SENT lease cannot be changed' using errcode = 'restrict_violation';
    end if;
    return new;
  end if;
  if old.finished_at is null or old.finished_at > now() - interval '90 days' then
    raise exception 'cerebro_dispatch_leases: only leases finished more than 90 days ago can be removed' using errcode = 'restrict_violation';
  end if;
  return old;
end
$$;
create trigger trg_cerebro_dispatch_leases_protect
  before update or delete on cerebro_dispatch_leases
  for each row execute function protect_dispatch_lease();

-- 3. Consent to be texted or called, one row per consent entry of the data file (same id).
create table tcpa_consent_records (
  id             text primary key,
  tenant_id      text,
  lead_id        text,
  subject        text not null check (subject in ('borrower', 'loan_officer')),
  channel        text not null check (channel in ('sms', 'call', 'ai_voice')),
  phone_hash     text not null,
  -- Which pepper made the hash, so a rotation can find the rows still on the old one.
  pepper_version integer not null check (pepper_version > 0),
  source         text not null,
  -- Fingerprint of the wording shown (src/lib/consent.ts consentTextVersion). The words stay in the data file.
  text_version   text,
  granted_at     timestamptz not null,
  revoked_at     timestamptz,
  revoked_source text,
  recorded_at    timestamptz not null default now(),
  constraint tcpa_consent_records_hash check (phone_hash ~ ('^v' || pepper_version || ':[0-9a-f]{64}$')),
  constraint tcpa_consent_records_revoked_pair check ((revoked_at is null) = (revoked_source is null))
);
create index tcpa_consent_records_active on tcpa_consent_records (phone_hash, channel) where revoked_at is null;
create index tcpa_consent_records_revoked on tcpa_consent_records (revoked_at) where revoked_at is not null;
create index tcpa_consent_records_pepper on tcpa_consent_records (pepper_version);

-- Where a consent goes 24 months after it was withdrawn. Kept: this is the proof it once existed.
create table tcpa_consent_records_archive (
  like tcpa_consent_records including defaults including constraints,
  archived_at timestamptz not null default now(),
  primary key (id)
);
create index tcpa_consent_records_archive_phone on tcpa_consent_records_archive (phone_hash);

-- 4. Numbers that said STOP. Never deleted: a START reply marks the row lifted and keeps it.
create table sms_global_suppression (
  phone_hash       text primary key,
  pepper_version   integer not null check (pepper_version > 0),
  active           boolean not null default true,
  source           text not null,
  first_stopped_at timestamptz not null default now(),
  last_stopped_at  timestamptz not null default now(),
  stop_count       integer not null default 1 check (stop_count > 0),
  lifted_at        timestamptz,
  lifted_source    text,
  constraint sms_global_suppression_hash check (phone_hash ~ ('^v' || pepper_version || ':[0-9a-f]{64}$')),
  constraint sms_global_suppression_lifted check (active = (lifted_at is null) and (lifted_at is null) = (lifted_source is null))
);
create index sms_global_suppression_pepper on sms_global_suppression (pepper_version);

create or replace function prevent_suppression_delete() returns trigger
language plpgsql as $$
begin
  raise exception 'sms_global_suppression is never deleted: % refused', tg_op using errcode = 'restrict_violation';
end
$$;
create trigger trg_sms_global_suppression_no_delete
  before delete on sms_global_suppression
  for each row execute function prevent_suppression_delete();
create trigger trg_sms_global_suppression_no_truncate
  before truncate on sms_global_suppression
  for each statement execute function prevent_suppression_delete();

-- 5. Clean-up. Moves consents withdrawn more than 24 months ago to the archive and removes leases
-- finished more than 90 days ago. Never touches sms_global_suppression or cerebro_audit_log, except
-- to add one line saying what it did. Nothing calls this until CEREBRO_RETENTION is on.
create or replace function cerebro_run_retention(out consents_archived integer, out leases_removed integer)
language plpgsql as $$
begin
  with moved as (
    delete from tcpa_consent_records where revoked_at < now() - interval '24 months' returning *
  )
  insert into tcpa_consent_records_archive
    (id, tenant_id, lead_id, subject, channel, phone_hash, pepper_version, source, text_version, granted_at, revoked_at, revoked_source, recorded_at)
  select id, tenant_id, lead_id, subject, channel, phone_hash, pepper_version, source, text_version, granted_at, revoked_at, revoked_source, recorded_at
    from moved;
  get diagnostics consents_archived = row_count;

  delete from cerebro_dispatch_leases where finished_at < now() - interval '90 days';
  get diagnostics leases_removed = row_count;

  if consents_archived > 0 or leases_removed > 0 then
    insert into cerebro_audit_log (event, actor, metadata)
    values ('retention_run', 'cerebro:retention',
            jsonb_build_object('consents_archived', consents_archived, 'leases_removed', leases_removed));
  end if;
end
$$;

-- 6. One line per loan officer for a week: what Cerebro sent, stopped and is holding for them.
create or replace function cerebro_weekly_lo_digest(p_from timestamptz, p_to timestamptz)
returns table (
  tenant_id text, sent bigint, blocked bigint, failed bigint, cancelled bigint,
  waiting_p1 bigint, waiting_p2 bigint, waiting_p3 bigint, oldest_waiting_at timestamptz,
  text_consents_added bigint, text_consents_withdrawn bigint, top_reason text
)
language sql stable as $$
  with lease as (
    select l.tenant_id,
      count(*) filter (where l.status = 'SENT'      and l.finished_at >= p_from and l.finished_at < p_to) as sent,
      count(*) filter (where l.status = 'BLOCKED'   and l.finished_at >= p_from and l.finished_at < p_to) as blocked,
      count(*) filter (where l.status = 'FAILED'    and l.finished_at >= p_from and l.finished_at < p_to) as failed,
      count(*) filter (where l.status = 'CANCELLED' and l.finished_at >= p_from and l.finished_at < p_to) as cancelled,
      count(*) filter (where l.status = 'QUARANTINED' and l.severity = 'P1' and l.created_at < p_to) as waiting_p1,
      count(*) filter (where l.status = 'QUARANTINED' and l.severity = 'P2' and l.created_at < p_to) as waiting_p2,
      count(*) filter (where l.status = 'QUARANTINED' and l.severity = 'P3' and l.created_at < p_to) as waiting_p3,
      min(l.created_at) filter (where l.status = 'QUARANTINED' and l.created_at < p_to) as oldest_waiting_at,
      mode() within group (order by l.reason) filter (
        where l.reason is not null and ((l.status = 'QUARANTINED' and l.created_at < p_to)
           or (l.status in ('BLOCKED', 'FAILED', 'CANCELLED') and l.finished_at >= p_from and l.finished_at < p_to))) as top_reason
    from cerebro_dispatch_leases l
    group by l.tenant_id
  ), consent as (
    select c.tenant_id,
      count(*) filter (where c.granted_at >= p_from and c.granted_at < p_to) as added,
      count(*) filter (where c.revoked_at >= p_from and c.revoked_at < p_to) as withdrawn
    from tcpa_consent_records c
    where c.channel = 'sms' and c.subject = 'borrower' and c.tenant_id is not null
    group by c.tenant_id
  )
  select coalesce(lease.tenant_id, consent.tenant_id),
    coalesce(lease.sent, 0), coalesce(lease.blocked, 0), coalesce(lease.failed, 0), coalesce(lease.cancelled, 0),
    coalesce(lease.waiting_p1, 0), coalesce(lease.waiting_p2, 0), coalesce(lease.waiting_p3, 0), lease.oldest_waiting_at,
    coalesce(consent.added, 0), coalesce(consent.withdrawn, 0), lease.top_reason
  from lease full join consent on consent.tenant_id = lease.tenant_id
  where coalesce(lease.sent, 0) + coalesce(lease.blocked, 0) + coalesce(lease.failed, 0) + coalesce(lease.cancelled, 0)
      + coalesce(lease.waiting_p1, 0) + coalesce(lease.waiting_p2, 0) + coalesce(lease.waiting_p3, 0)
      + coalesce(consent.added, 0) + coalesce(consent.withdrawn, 0) > 0
  order by 1
$$;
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
