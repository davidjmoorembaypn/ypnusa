-- Fails unless every Cerebro compliance table, index, lock and rule is in place. Reads only.
-- Run: npm run cerebro:schema-check   (psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/tests/cerebro_schema_assert.sql)
do $assert$
declare
  problems text[] := '{}';
  item record;
  body text;
begin
  -- Tables and the columns the app relies on.
  for item in
    select * from (values
      ('cerebro_audit_log', array['id','job_id','mlo_user_id','event','actor','metadata','created_at','event_ref','phone_hash','decision','severity','policy_version','payload_hash']),
      ('cerebro_dispatch_leases', array['id','event_id','tenant_id','channel','phone_hash','payload_hash','policy_version','status','severity','reason','lease_owner','lease_expires_at','attempt','provider_message_id','created_at','updated_at','finished_at']),
      ('tcpa_consent_records', array['id','tenant_id','lead_id','subject','channel','phone_hash','pepper_version','source','text_version','granted_at','revoked_at','revoked_source','recorded_at']),
      ('tcpa_consent_records_archive', array['id','tenant_id','lead_id','subject','channel','phone_hash','pepper_version','source','text_version','granted_at','revoked_at','revoked_source','recorded_at','archived_at']),
      ('sms_global_suppression', array['phone_hash','pepper_version','active','source','first_stopped_at','last_stopped_at','stop_count','lifted_at','lifted_source'])
    ) as expected (table_name, columns)
  loop
    if to_regclass(item.table_name) is null then
      problems := problems || format('table %s is missing', item.table_name);
    else
      problems := problems || array(
        select format('column %s.%s is missing', item.table_name, wanted)
        from unnest(item.columns) as wanted
        where not exists (
          select 1 from pg_attribute
          where attrelid = to_regclass(item.table_name) and attname = wanted and attnum > 0 and not attisdropped));
    end if;
  end loop;

  -- No table may hold a readable phone number.
  problems := problems || array(
    select format('%s.%s looks like a readable phone number', c.relname, a.attname)
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.oid in (to_regclass('cerebro_audit_log'), to_regclass('cerebro_dispatch_leases'), to_regclass('tcpa_consent_records'),
                    to_regclass('tcpa_consent_records_archive'), to_regclass('sms_global_suppression'))
      and a.attnum > 0 and not a.attisdropped
      and a.attname ~ '(phone|mobile|recipient|e164|msisdn)' and a.attname <> 'phone_hash');

  problems := problems || array(
    select format('index %s is missing', wanted)
    from unnest(array[
      'cerebro_audit_log_event_ref', 'cerebro_audit_log_phone', 'cerebro_audit_log_created',
      'cerebro_dispatch_leases_one_per_event', 'cerebro_dispatch_leases_expiring', 'cerebro_dispatch_leases_replay',
      'cerebro_dispatch_leases_waiting_phone', 'cerebro_dispatch_leases_finished_at', 'cerebro_dispatch_leases_tenant',
      'tcpa_consent_records_active', 'tcpa_consent_records_revoked', 'tcpa_consent_records_pepper',
      'tcpa_consent_records_archive_phone', 'sms_global_suppression_pkey', 'sms_global_suppression_pepper']) as wanted
    where to_regclass(wanted) is null);

  problems := problems || array(
    select format('rule %s is missing or not checked', wanted)
    from unnest(array[
      'cerebro_audit_log_actor_check', 'cerebro_dispatch_leases_sms_has_hash', 'cerebro_dispatch_leases_in_flight_is_held',
      'cerebro_dispatch_leases_quarantine_has_severity', 'cerebro_dispatch_leases_finished',
      'tcpa_consent_records_hash', 'tcpa_consent_records_revoked_pair', 'sms_global_suppression_hash',
      'sms_global_suppression_lifted']) as wanted
    where not exists (
      select 1 from pg_constraint
      where conname = wanted and convalidated and connamespace = (select relnamespace from pg_class where oid = to_regclass('cerebro_audit_log'))));

  -- The locks: right table, right moment, and switched on ('O' = on; a disabled trigger is 'D').
  for item in
    select * from (values
      ('trg_cerebro_audit_no_update', 'cerebro_audit_log', 'prevent_audit_mutation', array['BEFORE','UPDATE','DELETE']),
      ('trg_cerebro_audit_no_truncate', 'cerebro_audit_log', 'prevent_audit_mutation', array['BEFORE','TRUNCATE']),
      ('trg_cerebro_dispatch_leases_protect', 'cerebro_dispatch_leases', 'protect_dispatch_lease', array['BEFORE','UPDATE','DELETE']),
      ('trg_sms_global_suppression_no_delete', 'sms_global_suppression', 'prevent_suppression_delete', array['BEFORE','DELETE']),
      ('trg_sms_global_suppression_no_truncate', 'sms_global_suppression', 'prevent_suppression_delete', array['BEFORE','TRUNCATE'])
    ) as expected (trigger_name, table_name, function_name, moments)
  loop
    select pg_get_triggerdef(t.oid) into body
    from pg_trigger t join pg_proc p on p.oid = t.tgfoid
    where t.tgname = item.trigger_name and t.tgrelid = to_regclass(item.table_name)
      and p.proname = item.function_name and t.tgenabled in ('O', 'A');
    if body is null then
      problems := problems || format('lock %s on %s is missing or switched off', item.trigger_name, item.table_name);
    elsif exists (select 1 from unnest(item.moments) as moment where position(moment in body) = 0) then
      problems := problems || format('lock %s does not cover %s', item.trigger_name, array_to_string(item.moments, ' '));
    end if;
  end loop;

  -- The clean-up must never touch the STOP list or remove audit lines.
  select prosrc into body from pg_proc where oid = to_regprocedure('cerebro_run_retention()');
  if body is null then
    problems := problems || 'function cerebro_run_retention() is missing'::text;
  else
    if body ~* 'sms_global_suppression' then
      problems := problems || 'cerebro_run_retention() mentions the STOP list'::text;
    end if;
    if body ~* '(delete\s+from|update)\s+cerebro_audit_log' then
      problems := problems || 'cerebro_run_retention() changes the audit log'::text;
    end if;
    if body !~ '24 months' or body !~ '90 days' then
      problems := problems || 'cerebro_run_retention() does not use the 24-month and 90-day limits'::text;
    end if;
  end if;
  if to_regprocedure('cerebro_weekly_lo_digest(timestamptz,timestamptz)') is null then
    problems := problems || 'function cerebro_weekly_lo_digest() is missing'::text;
  end if;

  if cardinality(problems) > 0 then
    raise exception E'Cerebro schema check FAILED:\n  - %', array_to_string(problems, E'\n  - ');
  end if;
  raise notice 'Cerebro schema check passed: 5 tables, 15 indexes, 9 rules, 5 locks, 2 functions';
end
$assert$;
