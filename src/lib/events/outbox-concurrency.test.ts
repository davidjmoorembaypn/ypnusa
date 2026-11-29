import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { SqlClient } from "@/lib/persistence/sql-client";
import type { EventPublisher, OutboxMessage } from "./types";

/**
 * The real race: several outbox workers, and several recorders, on separate database
 * connections at the same moment. Needs a PostgreSQL server, so it runs only when
 * TEST_DATABASE_URL is set (CI starts one). The in-process engine used by events.test.ts has a
 * single connection and cannot show two workers overlapping.
 *
 * Every run works in its own schema and drops it afterwards.
 */
const url = process.env.TEST_DATABASE_URL?.trim();

describe("event outbox with several workers at once (PostgreSQL server)", { skip: url ? false : "TEST_DATABASE_URL is not set" }, () => {
  const schema = `ypn_events_${process.pid}_${Date.now()}`;
  let client: SqlClient;
  let admin: SqlClient;

  before(async () => {
    const { createPgClient, databaseSettings } = await import("@/lib/persistence/sql-client");
    const { runSchemaMigrations } = await import("@/lib/persistence/schema");
    const { ensureEventPartitions } = await import("./partitions");
    const base = databaseSettings({ DATABASE_URL: url } as unknown as NodeJS.ProcessEnv);
    assert.ok(base);
    admin = await createPgClient({ ...base, poolSize: 1 });
    await admin.exec(`create schema ${schema}`);
    const scoped = new URL(base.connectionString);
    scoped.searchParams.set("options", `-c search_path=${schema},public`);
    client = await createPgClient({ ...base, connectionString: scoped.toString(), poolSize: 12, statementTimeoutMs: 30_000 });
    await runSchemaMigrations(client);
    await ensureEventPartitions(client);
  });
  after(async () => {
    await client?.close();
    await admin?.exec(`drop schema if exists ${schema} cascade`);
    await admin?.close();
  });

  it("40 simultaneous attempts to record one idempotency key write exactly one event", async () => {
    const { recordEvent } = await import("./record");
    const results = await Promise.all(
      Array.from({ length: 40 }, () => recordEvent(client, { idempotencyKey: "stripe:evt_race", type: "subscription.started", source: "stripe_webhook" })),
    );
    assert.equal(results.filter((result) => result.recorded).length, 1);
    assert.equal(new Set(results.map((result) => result.eventId)).size, 1);
    const { rows } = await client.query<{ events: string; outbox: string }>(
      "select (select count(*) from events) as events, (select count(*) from event_outbox) as outbox",
    );
    assert.deepEqual({ events: Number(rows[0].events), outbox: Number(rows[0].outbox) }, { events: 1, outbox: 1 });
    await client.exec("truncate events, event_keys, event_outbox");
  });

  it("eight workers draining 600 rows publish every row exactly once, and none waits for another", async () => {
    const { recordEvent } = await import("./record");
    const { processOutboxOnce } = await import("./outbox");
    const total = 600;
    for (let start = 0; start < total; start += 50) {
      await Promise.all(
        Array.from({ length: 50 }, (_, offset) => recordEvent(client, { idempotencyKey: `drain-${start + offset}`, type: "lead.created", source: "web" })),
      );
    }

    const published: OutboxMessage[] = [];
    const publisher: EventPublisher = {
      async publish(messages) {
        // Long enough that the workers' claims overlap in time.
        await new Promise((resolve) => setTimeout(resolve, 5));
        published.push(...messages);
        return messages.map((message) => ({ id: message.id, ok: true }));
      },
    };
    const perWorker = await Promise.all(
      Array.from({ length: 8 }, async (_, index) => {
        let mine = 0;
        for (;;) {
          const pass = await processOutboxOnce(client, publisher, { workerId: `worker-${index}`, batchSize: 20 });
          if (pass.claimed === 0) return mine;
          mine += pass.published;
        }
      }),
    );

    assert.equal(published.length, total);
    assert.equal(new Set(published.map((message) => message.eventId)).size, total, "no row was published twice");
    assert.equal(perWorker.reduce((sum, count) => sum + count, 0), total);
    // Skip locked, not wait: the work is shared, not handed to whichever worker got there first.
    assert.ok(perWorker.filter((count) => count > 0).length >= 2, `rows per worker: ${perWorker.join(", ")}`);
    const { rows } = await client.query<{ left: string }>("select count(*) as left from event_outbox where status <> 'processed'");
    assert.equal(Number(rows[0].left), 0);
  });

  it("a worker holding rows in an open transaction does not block the others' claims", async () => {
    const { recordEvent } = await import("./record");
    const { claimOutboxBatch } = await import("./outbox");
    await client.exec("truncate events, event_keys, event_outbox");
    for (let index = 0; index < 6; index += 1) await recordEvent(client, { idempotencyKey: `held-${index}`, type: "lead.created", source: "web" });

    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let announce: (ids: string[]) => void = () => undefined;
    const claimed = new Promise<string[]>((resolve) => (announce = resolve));
    const holder = client.transaction(async (tx) => {
      announce((await claimOutboxBatch(tx, "worker-slow", 3)).map((message) => message.id));
      await gate;
    });
    try {
      // Whichever comes first: the holder has its rows, or the holder failed (which fails the test here).
      const heldIds = await Promise.race([claimed, holder.then(() => [] as string[])]);
      assert.equal(heldIds.length, 3);

      // The first three rows are locked and their claim is not committed. A second worker must
      // get the other three at once, not wait for the lock.
      const started = Date.now();
      const others = await claimOutboxBatch(client, "worker-fast", 10);
      assert.ok(Date.now() - started < 2_000, "the claim waited on the other worker's lock");
      assert.equal(others.length, 3);
      assert.equal(others.filter((message) => heldIds.includes(message.id)).length, 0);
    } finally {
      // Always let the holder finish, so a failed assertion cannot leave its transaction open
      // and the connection pool waiting on it at the end of the suite.
      release();
      await holder.catch(() => undefined);
    }
    assert.equal((await claimOutboxBatch(client, "worker-fast", 10)).length, 0);
  });

  it("two servers running the daily rollups at the same moment produce one set of rows", async () => {
    const { recordEvent } = await import("./record");
    const { runAggregation } = await import("./aggregation");
    await client.exec("truncate events, event_keys, event_outbox");
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (let index = 0; index < 20; index += 1) {
      await recordEvent(client, { idempotencyKey: `rollup-${index}`, type: "user.login", source: "web", userId: `lo_${index % 4}`, occurredAt: yesterday });
    }
    const runs = await Promise.all(Array.from({ length: 6 }, () => runAggregation(client)));
    assert.ok(runs.some((run) => run.ran && run.days.length > 0));
    const { rows } = await client.query<{ users: string; logins: string }>("select count(*) as users, sum(logins) as logins from user_daily_metrics");
    assert.deepEqual({ users: Number(rows[0].users), logins: Number(rows[0].logins) }, { users: 4, logins: 20 });
  });

  it("partitions created by several servers at once end up created exactly once", async () => {
    const { ensureEventPartitions, listEventPartitions } = await import("./partitions");
    const far = new Date("2031-03-10T00:00:00Z");
    const created = await Promise.all(Array.from({ length: 5 }, () => ensureEventPartitions(client, { now: far, monthsAhead: 2 })));
    assert.deepEqual(created.flat().sort(), ["events_y2031m03", "events_y2031m04", "events_y2031m05"]);
    const names = (await listEventPartitions(client)).map((partition) => partition.name);
    for (const name of ["events_y2031m03", "events_y2031m04", "events_y2031m05"]) assert.equal(names.filter((existing) => existing === name).length, 1);
  });
});
