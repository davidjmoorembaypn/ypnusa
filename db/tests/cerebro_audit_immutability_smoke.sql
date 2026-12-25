-- Proves the audit log cannot be changed: adds a line, tries to UPDATE it and to DELETE it (each inside its own
-- SAVEPOINT), and fails if either works. Everything is undone by the ROLLBACK at the end.
-- Plain SQL only (no psql commands), so scripts/test-audit-immutability.ts can run this same file.
begin;

insert into cerebro_audit_log (event, actor, event_ref, metadata)
values ('immutability_smoke', 'cerebro:gate', 'smoke-test', '{"smoke": true}');

savepoint before_update;
do $smoke$
declare refused boolean := false;
begin
  begin
    update cerebro_audit_log set event = 'edited' where event_ref = 'smoke-test';
  exception when restrict_violation then
    refused := true;
  end;
  if not refused then raise exception 'SMOKE FAILED: an UPDATE on cerebro_audit_log went through'; end if;
end
$smoke$;
rollback to savepoint before_update;

savepoint before_delete;
do $smoke$
declare refused boolean := false;
begin
  begin
    delete from cerebro_audit_log where event_ref = 'smoke-test';
  exception when restrict_violation then
    refused := true;
  end;
  if not refused then raise exception 'SMOKE FAILED: a DELETE on cerebro_audit_log went through'; end if;
end
$smoke$;
rollback to savepoint before_delete;

do $smoke$
begin
  if (select count(*) from cerebro_audit_log where event_ref = 'smoke-test' and event = 'immutability_smoke') <> 1 then
    raise exception 'SMOKE FAILED: the audit line is not there unchanged after both tries';
  end if;
end
$smoke$;

rollback;
