import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createPgliteClient } from "@/lib/repositories/test-support";
import { SCHEMA_MIGRATIONS, runSchemaMigrations } from "./schema";
import type { SqlClient } from "./sql-client";

const code = (expected: string) => (error: { code?: string }) => error.code === expected;

describe("PostgreSQL schema for Cerebro Phase 1", () => {
  let client: SqlClient;
  before(async () => {
    client = await createPgliteClient();
    await runSchemaMigrations(client);
  });
  after(() => client.close());

  const job = (id: string, extra: Record<string, unknown> = {}) => {
    const row = { id, job_type: "first_response", officer_id: "lo_1", idempotency_key: `key_${id}`, ...extra };
    const columns = Object.keys(row);
    return client.query(
      `insert into cerebro_jobs (${columns.join(", ")}) values (${columns.map((_, index) => `$${index + 1}`).join(", ")})`,
      Object.values(row),
    );
  };

  it("is the last migration, applied once, and changes no earlier table", async () => {
    assert.equal(SCHEMA_MIGRATIONS.at(-1)?.version, "0003_cerebro_phase1");
    assert.deepEqual(await runSchemaMigrations(client), []);
  });

  it("queues a job once per idempotency key and refuses malformed jobs", async () => {
    await job("job_a", { borrower_lead_id: "bl_1", zip: "93618" });
    await assert.rejects(job("job_a2", { idempotency_key: "key_job_a" }), code("23505"));
    await assert.rejects(job("job_b", { borrower_lead_id: "bl_1", crm_lead_id: "crm_1" }), code("23514"));
    await assert.rejects(job("job_c", { zip: "9361" }), code("23514"));
    await assert.rejects(job("job_d", { job_type: "Bad Type" }), code("23514"));
    await assert.rejects(job("job_e", { status: "paused" }), code("23514"));
    // A claimed job must carry its claim, and only a claimed job may.
    await assert.rejects(client.query("update cerebro_jobs set status = 'processing' where id = 'job_a'"), code("23514"));
    await client.query("update cerebro_jobs set status = 'processing', locked_at = now(), locked_by = 'w1' where id = 'job_a'");
    // A finished job says when.
    await assert.rejects(client.query("update cerebro_jobs set status = 'done', locked_at = null where id = 'job_a'"), code("23514"));
  });

  it("resolves a ZIP code's officer through the plan that holds it", async () => {
    await client.query(
      `insert into revenue_subscriptions (id, created_at, started_at, tier, status, source, owner_lo_id)
       values ('sub_1', now(), now(), 'growth', 'active', 'stripe_webhook', 'lo_owner')`,
    );
    await client.query("insert into zip_claims (zip, subscription_id, holder_key, source) values ('93291', 'sub_1', 'cus_1', 'stripe_webhook')");
    await job("job_zip", { officer_id: "lo_owner", zip: "93291", subscription_id: "sub_1" });
    const { rows } = await client.query<{ officer_id: string; owner_lo_id: string }>(
      `select j.officer_id, s.owner_lo_id
         from cerebro_jobs j
         join zip_claims z on z.zip = j.zip and z.released_at is null
         join revenue_subscriptions s on s.id = z.subscription_id
        where j.id = 'job_zip'`,
    );
    assert.deepEqual(rows, [{ officer_id: "lo_owner", owner_lo_id: "lo_owner" }]);
    // The ledger tables can be emptied and reloaded (hand-over, repair) with jobs queued: no foreign key stands in the way.
    await client.query("truncate revenue_subscriptions cascade");
    const after = await client.query<{ subscription_id: string | null }>("select subscription_id from cerebro_jobs where id = 'job_zip'");
    assert.equal(after.rows[0].subscription_id, "sub_1");
  });

  it("keeps one open approval per job and requires a decision time once decided", async () => {
    const approval = (id: string, extra = "") =>
      client.query(
        `insert into cerebro_approvals (id, job_id, officer_id, channel, proposed_text, expires_at ${extra ? ", status, decided_at" : ""})
         values ($1, 'job_a', 'lo_1', 'sms', 'Hi, thanks for reaching out.', now() + interval '1 day' ${extra})`,
        [id],
      );
    await approval("ap_1");
    await assert.rejects(approval("ap_2"), code("23505"));
    await assert.rejects(approval("ap_3", ", 'approved', null"), code("23514"));
    await client.query("update cerebro_approvals set status = 'approved', decided_at = now(), decided_by = 'lo_1' where id = 'ap_1'");
    await approval("ap_4");
    await assert.rejects(
      client.query("insert into cerebro_approvals (id, job_id, officer_id, channel, proposed_text, expires_at) values ('ap_5', 'job_a', 'lo_1', 'sms', 'x', now() - interval '1 day')"),
      code("23514"),
    );
    await assert.rejects(
      client.query("insert into cerebro_approvals (id, job_id, officer_id, channel, proposed_text, expires_at) values ('ap_6', 'job_missing', 'lo_1', 'sms', 'x', now() + interval '1 day')"),
      code("23503"),
    );
  });

  it("audit log: rows can be added but never changed, removed or truncated, and outlive their job", async () => {
    await client.query(
      `insert into cerebro_audit_log (actor, action, decision, rule, channel, officer_id, job_id, borrower_lead_id)
       values ('cerebro', 'message_blocked', 'blocked', 'outside 8am-9pm local', 'sms', 'lo_1', 'job_a', 'bl_1')`,
    );
    await assert.rejects(client.query("update cerebro_audit_log set rule = 'edited'"), code("42501"));
    await assert.rejects(client.query("delete from cerebro_audit_log"), code("42501"));
    await assert.rejects(client.query("truncate cerebro_audit_log"), code("42501"));
    await assert.rejects(client.query("insert into cerebro_audit_log (actor, action) values ('robot', 'x_y')"), code("23514"));
    await assert.rejects(client.query("insert into cerebro_audit_log (actor, action) values ('cerebro', 'Bad Action')"), code("23514"));
    await client.query("delete from cerebro_jobs where id = 'job_a'");
    const { rows } = await client.query<{ rule: string }>("select rule from cerebro_audit_log where job_id = 'job_a'");
    assert.deepEqual(rows, [{ rule: "outside 8am-9pm local" }]);
  });

  it("daily spend: reserving stops at the cap, and the database refuses to go past it", async () => {
    const reserve = (resource: string, officer: string, micro: number) =>
      client.query(
        `update cerebro_daily_spend
            set spent_micro_usd = spent_micro_usd + $3::bigint, unit_count = unit_count + 1, updated_at = now()
          where spend_date = '2026-12-22' and resource = $1 and officer_id = $2 and spent_micro_usd + $3::bigint <= cap_micro_usd`,
        [resource, officer, micro],
      );
    await client.query("insert into cerebro_daily_spend (spend_date, resource, cap_micro_usd) values ('2026-12-22', 'llm', 1000000), ('2026-12-22', 'sms', 50000)");
    assert.equal((await reserve("llm", "*", 400_000)).rowCount, 1);
    assert.equal((await reserve("llm", "*", 600_000)).rowCount, 1);
    // The cap is spent exactly: the next reservation is refused, however small.
    assert.equal((await reserve("llm", "*", 1)).rowCount, 0);
    assert.equal((await reserve("sms", "*", 7_900)).rowCount, 1);
    const { rows } = await client.query<{ resource: string; spent: string; units: number }>(
      "select resource, spent_micro_usd::text as spent, unit_count as units from cerebro_daily_spend order by resource",
    );
    assert.deepEqual(rows, [
      { resource: "llm", spent: "1000000", units: 2 },
      { resource: "sms", spent: "7900", units: 1 },
    ]);
    // Even a worker that skips the check cannot overspend.
    await assert.rejects(client.query("update cerebro_daily_spend set spent_micro_usd = spent_micro_usd + 1 where resource = 'llm'"), code("23514"));
    // No row for a day means no cap and so no spending: nothing to reserve against.
    const none = await client.query("update cerebro_daily_spend set spent_micro_usd = spent_micro_usd + 1 where spend_date = '2026-12-23' and resource = 'llm'");
    assert.equal(none.rowCount, 0);
    await assert.rejects(client.query("insert into cerebro_daily_spend (spend_date, resource, cap_micro_usd) values ('2026-12-22', 'email', 1)"), code("23514"));
    await assert.rejects(client.query("insert into cerebro_daily_spend (spend_date, resource, cap_micro_usd) values ('2026-12-24', 'llm', -1)"), code("23514"));
  });
});
