-- One line per loan officer for the last full week (Monday to Sunday, Pacific time): what Cerebro sent, what it
-- stopped, and what is still waiting for a person (P1 first). Reads only. The query is cerebro_weekly_lo_digest(),
-- migration 0004, so this file and the app can never count differently.
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/queries/cerebro_weekly_lo_digest.sql
with week as (
  select date_trunc('week', now() at time zone 'America/Los_Angeles') as this_monday
)
select digest.*
from week,
  cerebro_weekly_lo_digest(
    (week.this_monday - interval '7 days') at time zone 'America/Los_Angeles',
    week.this_monday at time zone 'America/Los_Angeles'
  ) as digest
order by digest.waiting_p1 desc, digest.waiting_p2 desc, digest.waiting_p3 desc, digest.tenant_id;
