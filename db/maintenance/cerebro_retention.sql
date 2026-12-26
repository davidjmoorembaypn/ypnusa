-- Runs the Cerebro clean-up once (the rules are in cerebro_run_retention(), migration 0004):
--   * text consents withdrawn more than 24 months ago move to tcpa_consent_records_archive;
--   * leases finished more than 90 days ago are removed;
--   * sms_global_suppression (the STOP list) and cerebro_audit_log are never removed from.
-- Changes data. Take a backup first. Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/maintenance/cerebro_retention.sql
begin;
select consents_archived, leases_removed from cerebro_run_retention();
commit;
