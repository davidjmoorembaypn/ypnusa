import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { createPgliteClient } from "@/lib/repositories/test-support";
import { runSchemaMigrations } from "./schema";
import type { SqlClient } from "./sql-client";

const hash = (letter: string, version = 1) => `v${version}:${letter.repeat(64)}`;
const refusedByLock = (error: { code?: string }) => error.code === "23001";
const brokenRule = (error: { code?: string }) => error.code === "23514";

describe("migration 0004: Cerebro's audit log, leases, consent and STOP list", () => {
  let db: SqlClient;
  before(async () => {
    db = await createPgliteClient();
    await runSchemaMigrations(db);
  });
  after(() => db.close());

  const lease = (event: string, extra = "status, finished_at", values = "'SENT', now()") =>
    db.exec(`insert into cerebro_dispatch_leases (event_id, tenant_id, channel, phone_hash, payload_hash, policy_version, ${extra})
             values ('${event}', 'lo_1', 'sms', '${hash("a")}', '${"b".repeat(64)}', 'test', ${values})`);
  const consent = (id: string, revoked: string | null) =>
    db.exec(`insert into tcpa_consent_records (id, tenant_id, subject, channel, phone_hash, pepper_version, source, granted_at, revoked_at, revoked_source)
             values ('${id}', 'lo_1', 'borrower', 'sms', '${hash("a")}', 1, 'intake_form', now() - interval '3 years',
                     ${revoked ? `now() - interval '${revoked}', 'sms_stop'` : "null, null"})`);

  it("passes the same schema check and smoke test the gate runs", async () => {
    for (const file of ["cerebro_schema_assert.sql", "cerebro_audit_immutability_smoke.sql"]) {
      await db.exec(readFileSync(new URL(`../../../db/tests/${file}`, import.meta.url), "utf8"));
    }
  });

  it("refuses to change, delete or empty the audit log", async () => {
    await db.exec("insert into cerebro_audit_log (event, actor) values ('kept', 'webhook:twilio')");
    await assert.rejects(db.exec("update cerebro_audit_log set event = 'edited'"), refusedByLock);
    await assert.rejects(db.exec("delete from cerebro_audit_log"), refusedByLock);
    await assert.rejects(db.exec("truncate cerebro_audit_log"), refusedByLock);
    await assert.rejects(db.exec("insert into cerebro_audit_log (event, actor) values ('x', 'anyone')"), brokenRule);
  });

  it("refuses a readable phone number in every table", async () => {
    await assert.rejects(db.exec("insert into cerebro_audit_log (event, actor, phone_hash) values ('x', 'cerebro:gate', '+15595120372')"), brokenRule);
    await assert.rejects(db.exec("insert into sms_global_suppression (phone_hash, pepper_version, source) values ('5595120372', 1, 'x')"), brokenRule);
    // The version column and the hash's own prefix must agree.
    await assert.rejects(db.exec(`insert into sms_global_suppression (phone_hash, pepper_version, source) values ('${hash("a", 2)}', 1, 'x')`), brokenRule);
  });

  it("never lets a sent message be un-sent", async () => {
    await lease("sent_1");
    await assert.rejects(db.exec("update cerebro_dispatch_leases set status = 'PENDING', finished_at = null where event_id = 'sent_1'"), refusedByLock);
    await assert.rejects(db.exec("delete from cerebro_dispatch_leases where event_id = 'sent_1'"), refusedByLock);
  });

  it("keeps lease states consistent", async () => {
    await assert.rejects(lease("bad_1", "status", "'IN_FLIGHT'"), brokenRule, "in flight with nobody holding it");
    await assert.rejects(lease("bad_2", "status", "'QUARANTINED'"), brokenRule, "quarantined with no severity");
    await assert.rejects(lease("bad_3", "status", "'SENT'"), brokenRule, "sent with no finish time");
    await lease("once", "status", "'PENDING'");
    await assert.rejects(lease("once", "status", "'PENDING'"), (error: { code?: string }) => error.code === "23505");
  });

  it("clean-up: archives after 24 months, removes finished leases after 90 days, and leaves the STOP list alone", async () => {
    await consent("consent_live", null);
    await consent("consent_recent", "23 months");
    await consent("consent_old", "25 months");
    await lease("old_sent", "status, finished_at", "'SENT', now() - interval '91 days'");
    await lease("old_blocked", "status, finished_at", "'BLOCKED', now() - interval '91 days'");
    await lease("recent_sent", "status, finished_at", "'SENT', now() - interval '89 days'");
    await lease("old_waiting", "status, severity, created_at", "'QUARANTINED', 'P1', now() - interval '200 days'");
    await db.exec(`insert into sms_global_suppression (phone_hash, pepper_version, source, first_stopped_at, last_stopped_at)
                   values ('${hash("c")}', 1, 'sms_stop', now() - interval '9 years', now() - interval '9 years')`);

    const { rows } = await db.query<{ consents_archived: number; leases_removed: number }>("select * from cerebro_run_retention()");
    assert.deepEqual(rows[0], { consents_archived: 1, leases_removed: 2 });

    const ids = async (sql: string) => (await db.query<{ id: string }>(sql)).rows.map((row) => row.id);
    assert.deepEqual(await ids("select id from tcpa_consent_records order by id"), ["consent_live", "consent_recent"]);
    assert.deepEqual(await ids("select id from tcpa_consent_records_archive"), ["consent_old"]);
    assert.deepEqual(await ids("select event_id as id from cerebro_dispatch_leases where event_id like 'old%' or event_id = 'recent_sent' order by 1"), ["old_waiting", "recent_sent"]);
    assert.equal((await db.query("select 1 from sms_global_suppression")).rows.length, 1);
    await assert.rejects(db.exec("delete from sms_global_suppression"), refusedByLock);
    await assert.rejects(db.exec("truncate sms_global_suppression"), refusedByLock);
    assert.equal((await db.query("select 1 from cerebro_audit_log where event = 'retention_run'")).rows.length, 1);

    // A second run finds nothing and writes nothing.
    assert.deepEqual((await db.query("select * from cerebro_run_retention()")).rows[0], { consents_archived: 0, leases_removed: 0 });
    assert.equal((await db.query("select 1 from cerebro_audit_log where event = 'retention_run'")).rows.length, 1);
  });

  it("weekly digest counts one loan officer's week, and leaves out other weeks and other officers", async () => {
    const insert = (event: string, tenant: string, status: string, at: string, reason: string | null = null, severity: string | null = null) =>
      db.query(
        `insert into cerebro_dispatch_leases (event_id, tenant_id, channel, phone_hash, payload_hash, policy_version, status, severity, reason, created_at, finished_at)
         values ($1, $2, 'sms', $3, $4, 'test', $5, $6, $7, $8::timestamptz, case when $5 in ('SENT','BLOCKED') then $8::timestamptz end)`,
        [event, tenant, hash("d"), "e".repeat(64), status, severity, reason, at],
      );
    await insert("w1", "lo_week", "SENT", "2026-11-03T18:00:00Z");
    await insert("w2", "lo_week", "SENT", "2026-11-09T00:00:00Z"); // the next week
    await insert("w3", "lo_week", "BLOCKED", "2026-11-04T18:00:00Z", "no_consent");
    await insert("w4", "lo_week", "BLOCKED", "2026-11-04T19:00:00Z", "no_consent");
    await insert("w5", "lo_week", "QUARANTINED", "2026-10-20T18:00:00Z", "rate_or_payment", "P2"); // older, still waiting
    await insert("w6", "lo_other", "QUARANTINED", "2026-11-05T18:00:00Z", "classifier_timeout", "P1");
    await db.exec(`insert into tcpa_consent_records (id, tenant_id, subject, channel, phone_hash, pepper_version, source, granted_at, revoked_at, revoked_source)
                   values ('w_c1', 'lo_week', 'borrower', 'sms', '${hash("d")}', 1, 'intake_form', '2026-11-03T10:00:00Z', '2026-11-05T10:00:00Z', 'sms_stop')`);
    const { rows } = await db.query<Record<string, unknown>>(
      "select * from cerebro_weekly_lo_digest('2026-11-02T00:00:00Z', '2026-11-09T00:00:00Z') where tenant_id in ('lo_week', 'lo_other') order by tenant_id",
    );
    const numbers = (row: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(row).filter(([key]) => key !== "oldest_waiting_at" && key !== "tenant_id" && key !== "top_reason").map(([key, value]) => [key, Number(value)]));
    assert.deepEqual(rows.map((row) => row.tenant_id), ["lo_other", "lo_week"]);
    assert.deepEqual(numbers(rows[1]), {
      sent: 1, blocked: 2, failed: 0, cancelled: 0, waiting_p1: 0, waiting_p2: 1, waiting_p3: 0, text_consents_added: 1, text_consents_withdrawn: 1,
    });
    assert.equal(rows[1].top_reason, "no_consent");
    assert.equal(Number(rows[0].waiting_p1), 1);
  });
});
