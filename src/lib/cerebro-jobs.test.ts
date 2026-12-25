import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createPgliteClient, dropAllTables } from "@/lib/repositories/test-support";
import { runSchemaMigrations } from "@/lib/persistence/schema";
import type { SqlClient } from "@/lib/persistence/sql-client";
import {
  appendCerebroAudit,
  claimNextCerebroJob,
  enqueueCerebroJob,
  finishCerebroJob,
  reserveDailySpend,
} from "./cerebro-jobs";

describe("Cerebro job queue, spend caps and audit log (migration 0003)", () => {
  let db: SqlClient;
  before(async () => {
    db = await createPgliteClient();
  });
  after(() => db.close());
  beforeEach(async () => {
    await dropAllTables(db);
    await db.exec("drop function if exists cerebro_audit_log_append_only() cascade");
    await db.query("drop table if exists schema_migrations");
    await runSchemaMigrations(db);
  });

  const job = (key: string, extra: Partial<Parameters<typeof enqueueCerebroJob>[1]> = {}) =>
    enqueueCerebroJob(db, { mloUserId: "lo_1", jobType: "lead_triage", idempotencyKey: key, zip: "93618", ...extra });

  it("queues a job once per idempotency key", async () => {
    const first = await job("lead_triage:lead_1:v1");
    const again = await job("lead_triage:lead_1:v1");
    assert.equal(first.created, true);
    assert.deepEqual(again, { id: first.id, created: false });
    const { rows } = await db.query("select 1 from cerebro_jobs");
    assert.equal(rows.length, 1);
  });

  it("refuses a bad ZIP code, job type or a running job with no lock", async () => {
    await assert.rejects(job("k1", { zip: "9361" }));
    await assert.rejects(job("k2", { jobType: "rate_note" as never }));
    await assert.rejects(db.query("insert into cerebro_jobs (mlo_user_id, job_type, idempotency_key, status) values ('lo_1', 'lead_triage', 'k3', 'running')"));
  });

  it("gives each due job to one worker only, and skips jobs that are not due yet", async () => {
    await job("due");
    await job("later", { runAfter: new Date(Date.now() + 3_600_000) });
    const a = await claimNextCerebroJob(db, "worker-a");
    const b = await claimNextCerebroJob(db, "worker-b");
    assert.equal(a?.idempotency_key, "due");
    assert.equal(a?.status, "running");
    assert.equal(a?.attempts, 1);
    assert.equal(b, null);
  });

  it("takes back a job whose worker stopped responding, and the old worker can no longer finish it", async () => {
    await job("stuck");
    const first = await claimNextCerebroJob(db, "worker-a");
    assert.ok(first);
    await db.query("update cerebro_jobs set locked_at = now() - interval '11 minutes'");
    const retaken = await claimNextCerebroJob(db, "worker-b");
    assert.equal(retaken?.id, first.id);
    assert.equal(retaken?.attempts, 2);
    assert.equal(await finishCerebroJob(db, first.id, "worker-a", { status: "succeeded" }), false);
    assert.equal(await finishCerebroJob(db, first.id, "worker-b", { status: "succeeded", tokensUsed: 900, costCents: 2 }), true);
    const { rows } = await db.query<{ status: string; tokens_used: number; locked_by: string | null }>("select status, tokens_used, locked_by from cerebro_jobs");
    assert.deepEqual(rows[0], { status: "succeeded", tokens_used: 900, locked_by: null });
  });

  it("marks a stuck job failed once it has used up its attempts, so nothing stays running forever", async () => {
    await job("last-try", { maxAttempts: 1 });
    await claimNextCerebroJob(db, "worker-a");
    await db.query("update cerebro_jobs set locked_at = now() - interval '11 minutes'");
    assert.equal(await claimNextCerebroJob(db, "worker-b"), null);
    const { rows } = await db.query<{ status: string }>("select status from cerebro_jobs");
    assert.equal(rows[0].status, "failed");
  });

  it("retries a failed attempt later, and fails it after the last attempt", async () => {
    const { id } = await job("flaky", { maxAttempts: 2 });
    await claimNextCerebroJob(db, "w");
    assert.equal(await finishCerebroJob(db, id, "w", { status: "retry", error: "timeout", retryInSeconds: 0 }), true);
    let { rows } = await db.query<{ status: string }>("select status from cerebro_jobs");
    assert.equal(rows[0].status, "queued");
    await claimNextCerebroJob(db, "w");
    await finishCerebroJob(db, id, "w", { status: "retry", error: "timeout again", retryInSeconds: 0 });
    ({ rows } = await db.query<{ status: string }>("select status from cerebro_jobs"));
    assert.equal(rows[0].status, "failed");
  });

  it("never lets the day's spend go over the cap, even when the cap is reached exactly", async () => {
    const day = "2026-12-22";
    assert.equal(await reserveDailySpend(db, "sms", 1, 2, day), true);
    assert.equal(await reserveDailySpend(db, "sms", 1, 2, day), true);
    assert.equal(await reserveDailySpend(db, "sms", 1, 2, day), false);
    assert.equal(await reserveDailySpend(db, "llm_tokens", 5000, 4000, day), false);
    assert.equal(await reserveDailySpend(db, "sms", 1, 2, "2026-12-23"), true);
    const { rows } = await db.query<{ used: string }>("select used::text from cerebro_daily_spend where spend_date = $1 and kind = 'sms'", [day]);
    assert.equal(rows[0].used, "2");
    // The database itself refuses spend over the cap, even from code that skips the helper.
    await assert.rejects(db.query("update cerebro_daily_spend set used = cap + 1"));
  });

  it("keeps the audit log append-only", async () => {
    const { id } = await job("audited");
    await appendCerebroAudit(db, { jobId: id, mloUserId: "lo_1", event: "job_claimed", actor: "cerebro:worker" });
    await appendCerebroAudit(db, { mloUserId: "lo_1", event: "draft_approved", actor: "user:lo_1", metadata: { channel: "sms" } });
    await assert.rejects(db.query("update cerebro_audit_log set event = 'edited'"), /append-only/);
    await assert.rejects(db.query("delete from cerebro_audit_log"), /append-only/);
    await assert.rejects(db.query("delete from cerebro_jobs where id = $1::bigint", [id]));
    await assert.rejects(appendCerebroAudit(db, { mloUserId: "lo_1", event: "x", actor: "someone" as never }));
    const { rows } = await db.query("select 1 from cerebro_audit_log");
    assert.equal(rows.length, 2);
  });
});
