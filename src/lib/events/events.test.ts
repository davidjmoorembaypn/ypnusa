import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { runSchemaMigrations } from "@/lib/persistence/schema";
import type { SqlClient } from "@/lib/persistence/sql-client";
import { createPgliteClient } from "@/lib/repositories/test-support";
import { AGGREGATION_PIPELINE, rebuildDay, runAggregation } from "./aggregation";
import {
  claimOutboxBatch,
  markPublished,
  outboxStats,
  processOutboxOnce,
  purgeDelivered,
  releaseStuckClaims,
  requeueDead,
} from "./outbox";
import { dropExpiredPartitions, ensureEventPartitions, listEventPartitions, partitionFor } from "./partitions";
import { recordEvent } from "./record";
import { COUNTED_EVENTS, EventRejectedError, type EventInput, type EventPublisher, type OutboxMessage } from "./types";

/** Runs on an in-process PostgreSQL: the SQL, locks and partitions under test are PostgreSQL's own. */
describe("event pipeline", () => {
  let client: SqlClient;
  let sequence = 0;

  before(async () => {
    client = await createPgliteClient();
    await runSchemaMigrations(client);
  });
  after(() => client.close());
  beforeEach(async () => {
    for (const partition of await listEventPartitions(client)) await client.exec(`drop table ${partition.name}`);
    await client.exec(
      "truncate events, event_keys, event_outbox, user_daily_metrics, territory_daily_metrics, revenue_daily_metrics, aggregation_state",
    );
  });

  const event = (overrides: Partial<EventInput> = {}): EventInput => {
    sequence += 1;
    return { idempotencyKey: `key-${sequence}`, type: COUNTED_EVENTS.leadCreated, source: "web", ...overrides };
  };
  const count = async (sql: string, params: unknown[] = []) => Number((await client.query<{ n: string }>(sql, params)).rows[0].n);
  /** A publisher that delivers everything except the event types listed. */
  const publisherFailing = (...types: string[]): EventPublisher & { seen: OutboxMessage[] } => {
    const seen: OutboxMessage[] = [];
    return {
      seen,
      async publish(messages) {
        seen.push(...messages);
        return messages.map((message) =>
          types.includes(message.eventType) ? { id: message.id, ok: false, error: "ThrottlingException" } : { id: message.id, ok: true },
        );
      },
    };
  };

  describe("recording", () => {
    it("writes the event and its outbox row together, with the envelope that will be published", async () => {
      const occurredAt = new Date("2026-11-20T15:04:05.000Z");
      const result = await recordEvent(
        client,
        event({ type: COUNTED_EVENTS.loanFunded, userId: "lo_1", territoryId: "93618", amountCents: 45_000_000, occurredAt, payload: { product: "fha" } }),
        new Date("2026-11-20T16:00:00Z"),
      );
      assert.equal(result.recorded, true);

      const stored = await client.query<{ event_type: string; user_id: string; amount_cents: string; payload: { product: string } }>(
        "select event_type, user_id, amount_cents, payload from events where id = $1::uuid",
        [result.eventId],
      );
      assert.equal(stored.rows.length, 1);
      assert.equal(stored.rows[0].user_id, "lo_1");
      assert.equal(Number(stored.rows[0].amount_cents), 45_000_000);

      const [message] = await claimOutboxBatch(client, "worker-a", 10);
      assert.equal(message.eventId, result.eventId);
      assert.equal(message.eventType, COUNTED_EVENTS.loanFunded);
      assert.equal(message.eventTime, "2026-11-20T15:04:05.000Z");
      assert.deepEqual(message.envelope, {
        id: result.eventId,
        type: COUNTED_EVENTS.loanFunded,
        time: "2026-11-20T15:04:05.000Z",
        source: "web",
        userId: "lo_1",
        accountId: null,
        entityType: null,
        entityId: null,
        territoryId: "93618",
        amountCents: 45_000_000,
        payload: { product: "fha" },
      });
    });

    it("records the same idempotency key once, even when the retry carries a different time", async () => {
      // Two real month partitions, so the retry really would land in a different table.
      await ensureEventPartitions(client, { now: new Date("2026-10-15T00:00:00Z"), monthsAhead: 1 });
      const fixed = new Date("2026-11-02T00:00:00Z");
      const first = await recordEvent(client, event({ idempotencyKey: "stripe:evt_1", occurredAt: new Date("2026-10-31T23:59:00Z") }), fixed);
      // A retry a minute later belongs to November: a per-partition unique index would let it in.
      const second = await recordEvent(client, event({ idempotencyKey: "stripe:evt_1", occurredAt: new Date("2026-11-01T00:00:30Z") }), fixed);
      assert.equal(first.recorded, true);
      assert.deepEqual(second, { eventId: first.eventId, recorded: false });
      assert.equal(await count("select count(*) as n from events_y2026m10"), 1);
      assert.equal(await count("select count(*) as n from events_y2026m11"), 0);
      assert.equal(await count("select count(*) as n from events"), 1);
      assert.equal(await count("select count(*) as n from event_outbox"), 1);
    });

    it("leaves nothing behind when the business transaction rolls back", async () => {
      await assert.rejects(
        client.transaction(async (tx) => {
          await recordEvent(tx, event({ idempotencyKey: "rolled-back" }));
          throw new Error("the business write failed");
        }),
      );
      assert.equal(await count("select count(*) as n from events"), 0);
      assert.equal(await count("select count(*) as n from event_keys"), 0);
      assert.equal(await count("select count(*) as n from event_outbox"), 0);
      // The key is free again: the retry is recorded.
      assert.equal((await recordEvent(client, event({ idempotencyKey: "rolled-back" }))).recorded, true);
    });

    it("refuses an event that carries personal data, a bad name or a future time, and writes nothing", async () => {
      const refused: Array<Partial<EventInput>> = [
        { payload: { contact: "borrower@example.com" } },
        { payload: { phone: "5595551234" } },
        // The same number as a number, not text, is just as personal.
        { payload: { phone: 5595551234 } },
        { payload: { balance: -1234567.5 } },
        { payload: { n: 1_000_000 } },
        // So large that it prints in exponent form, with no run of digits to match.
        { payload: { n: 1e21 } },
        { payload: { n: -1e21 } },
        { payload: { note: "x".repeat(201) } },
        // A character PostgreSQL cannot store is refused here, not by the database.
        { payload: { note: "a\u0000b" } },
        { userId: "lo_\u00001" },
        // A key that is not a plain name (here, an email address used as the key by mistake).
        { payload: { "borrower@example.com": true } },
        { type: "Lead Created" },
        { type: "lead" },
        { source: "Stripe Webhook" },
        { idempotencyKey: " " },
        { amountCents: 12.5 },
        { occurredAt: new Date(Date.now() + 60 * 60 * 1000) },
      ];
      for (const overrides of refused) {
        await assert.rejects(recordEvent(client, event(overrides)), EventRejectedError, JSON.stringify(Object.keys(overrides)));
      }
      assert.equal(await count("select count(*) as n from event_keys"), 0);
    });

    it("never puts the refused value, or a refused key, in the error message", async () => {
      const refused: Array<NonNullable<EventInput["payload"]>> = [{ contact: "borrower@example.com" }, { "borrower@example.com": "x" }, { phone: 5595551234 }];
      for (const payload of refused) {
        await assert.rejects(recordEvent(client, event({ payload })), (error: Error) => {
          assert.ok(!error.message.includes("borrower"), error.message);
          assert.ok(!error.message.includes("5595551234"), error.message);
          return true;
        });
      }
    });

    it("accepts small numbers and ordinary text in a payload", async () => {
      const result = await recordEvent(client, event({ payload: { attempts: 3, ratio: 0.25, year: 2026, most: 999_999.5, least: -999_999, product: "fha", open: true, note: null } }));
      assert.equal(result.recorded, true);
    });
  });

  describe("outbox", () => {
    it("a claimed row cannot be claimed again, and rows come back oldest first", async () => {
      for (let index = 0; index < 5; index += 1) await recordEvent(client, event());
      const first = await claimOutboxBatch(client, "worker-a", 3);
      const second = await claimOutboxBatch(client, "worker-b", 10);
      const third = await claimOutboxBatch(client, "worker-c", 10);
      assert.equal(first.length, 3);
      assert.equal(second.length, 2);
      assert.equal(third.length, 0);
      const ids = [...first, ...second].map((message) => Number(message.id));
      assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
      assert.equal(new Set(ids).size, 5);
      assert.ok(first.every((message) => message.attemptCount === 1));
    });

    it("marks each row by its own result: delivered rows are done, a failed row waits and is retried later", async () => {
      await recordEvent(client, event({ type: COUNTED_EVENTS.leadCreated }));
      await recordEvent(client, event({ type: COUNTED_EVENTS.loanFunded }));
      await recordEvent(client, event({ type: COUNTED_EVENTS.userLogin }));

      const result = await processOutboxOnce(client, publisherFailing(COUNTED_EVENTS.loanFunded), { workerId: "worker-a" });
      assert.deepEqual(result, { claimed: 3, published: 2, retried: 1, dead: 0 });

      const waiting = await client.query<{ status: string; attempt_count: number; last_error: string; wait: string; locked_by: string | null }>(
        "select status, attempt_count, last_error, extract(epoch from next_attempt_at - now()) as wait, locked_by from event_outbox where status <> 'processed'",
      );
      assert.equal(waiting.rows.length, 1);
      assert.equal(waiting.rows[0].status, "pending");
      assert.equal(waiting.rows[0].last_error, "ThrottlingException");
      assert.equal(waiting.rows[0].locked_by, null);
      // First failure: about 30 seconds.
      assert.ok(Number(waiting.rows[0].wait) > 20 && Number(waiting.rows[0].wait) <= 30, `waits ${waiting.rows[0].wait}s`);

      // Not due yet: the next pass leaves it alone.
      assert.equal((await processOutboxOnce(client, publisherFailing(), { workerId: "worker-a" })).claimed, 0);
      await client.query("update event_outbox set next_attempt_at = now() where status = 'pending'");
      assert.deepEqual(await processOutboxOnce(client, publisherFailing(), { workerId: "worker-a" }), { claimed: 1, published: 1, retried: 0, dead: 0 });
      assert.deepEqual(await outboxStats(client), { pending: 0, processing: 0, dead: 0, oldestPendingSeconds: null });
    });

    it("waits twice as long after each failure, up to the limit, then gives up and keeps the row as dead", async () => {
      await recordEvent(client, event({ type: COUNTED_EVENTS.loanFunded }));
      const retry = { maxAttempts: 4, baseDelaySeconds: 30, maxDelaySeconds: 100 };
      const waits: number[] = [];
      for (let attempt = 1; attempt <= 4; attempt += 1) {
        const result = await processOutboxOnce(client, publisherFailing(COUNTED_EVENTS.loanFunded), { workerId: "worker-a", retry });
        assert.equal(result.claimed, 1, `attempt ${attempt}`);
        const { rows } = await client.query<{ status: string; wait: string }>(
          "select status, extract(epoch from next_attempt_at - now()) as wait from event_outbox",
        );
        if (attempt < 4) {
          assert.equal(rows[0].status, "pending");
          waits.push(Number(rows[0].wait));
          await client.query("update event_outbox set next_attempt_at = now()");
        } else {
          assert.equal(rows[0].status, "dead");
          assert.equal(result.dead, 1);
        }
      }
      // 30s, 60s, then capped at 100s rather than 120s. What is read back is the time still
      // left, so a slow machine may have used a few seconds of it; it can never be more.
      [30, 60, 100].forEach((expected, index) => {
        assert.ok(waits[index] <= expected && waits[index] > expected - 10, `attempt ${index + 1} waits ${waits[index]}s, expected about ${expected}s`);
      });

      // A dead row is never claimed...
      assert.equal((await claimOutboxBatch(client, "worker-a", 10)).length, 0);
      assert.equal((await outboxStats(client)).dead, 1);
      // ...until it is replayed, with a fresh set of attempts.
      assert.equal(await requeueDead(client), 1);
      const [replayed] = await claimOutboxBatch(client, "worker-a", 10);
      assert.equal(replayed.attemptCount, 1);
    });

    it("puts the whole batch back when the publisher itself fails, and treats a missing answer as a failure", async () => {
      await recordEvent(client, event());
      await recordEvent(client, event());
      const broken: EventPublisher = {
        publish: async () => {
          throw Object.assign(new Error("socket hang up"), { name: "TimeoutError" });
        },
      };
      assert.deepEqual(await processOutboxOnce(client, broken, { workerId: "worker-a" }), { claimed: 2, published: 0, retried: 2, dead: 0 });
      assert.equal(await count("select count(*) as n from event_outbox where status = 'pending' and last_error = 'TimeoutError'"), 2);

      await client.query("update event_outbox set next_attempt_at = now()");
      const silent: EventPublisher = { publish: async () => [] };
      assert.deepEqual(await processOutboxOnce(client, silent, { workerId: "worker-a" }), { claimed: 2, published: 0, retried: 2, dead: 0 });
      assert.equal(await count("select count(*) as n from event_outbox where last_error = 'no_result'"), 2);
    });

    it("takes back a claim whose worker stopped, and a late answer from that worker changes nothing", async () => {
      await recordEvent(client, event());
      const [abandoned] = await claimOutboxBatch(client, "worker-crashed", 10);
      // Still fresh: left alone.
      assert.equal(await releaseStuckClaims(client, 300), 0);
      await client.query("update event_outbox set locked_at = now() - interval '10 minutes'");
      assert.equal(await releaseStuckClaims(client, 300), 1);

      const [reclaimed] = await claimOutboxBatch(client, "worker-b", 10);
      assert.equal(reclaimed.id, abandoned.id);
      assert.equal(reclaimed.attemptCount, 2);
      // The first worker wakes up and reports success: the row is worker-b's now.
      assert.equal(await markPublished(client, "worker-crashed", [abandoned.id]), 0);
      assert.equal(await count("select count(*) as n from event_outbox where status = 'processing' and locked_by = 'worker-b'"), 1);
      assert.equal(await markPublished(client, "worker-b", [reclaimed.id]), 1);
    });

    it("a row that keeps taking its worker down is given up on instead of being retried forever", async () => {
      await recordEvent(client, event());
      const retry = { maxAttempts: 2, baseDelaySeconds: 30, maxDelaySeconds: 3600 };
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        assert.equal((await claimOutboxBatch(client, `worker-${attempt}`, 10)).length, 1);
        await client.query("update event_outbox set locked_at = now() - interval '10 minutes'");
        assert.equal(await releaseStuckClaims(client, 300, retry), 1);
      }
      assert.equal(await count("select count(*) as n from event_outbox where status = 'dead' and last_error = 'claim_abandoned'"), 1);
    });

    it("removes delivered rows after the keep period and never an undelivered one", async () => {
      await recordEvent(client, event());
      await recordEvent(client, event());
      await recordEvent(client, event());
      const batch = await claimOutboxBatch(client, "worker-a", 2);
      await markPublished(client, "worker-a", batch.map((message) => message.id));
      await client.query("update event_outbox set processed_at = now() - interval '91 days' where id = $1::bigint", [batch[0].id]);
      await client.query("update event_outbox set created_at = now() - interval '200 days' where status = 'pending'");
      assert.equal(await purgeDelivered(client, 90), 1);
      assert.equal(await count("select count(*) as n from event_outbox"), 2);
      assert.equal(await count("select count(*) as n from event_outbox where status = 'pending'"), 1);
    });
  });

  describe("daily rollups", () => {
    const at = (iso: string) => new Date(iso);
    const seedDay = async () => {
      const day = "2026-11-10T";
      const events: Array<Partial<EventInput>> = [
        { type: COUNTED_EVENTS.userLogin, userId: "lo_1", occurredAt: at(`${day}09:00:00Z`) },
        { type: COUNTED_EVENTS.userLogin, userId: "lo_1", occurredAt: at(`${day}18:00:00Z`) },
        { type: COUNTED_EVENTS.leadCreated, userId: "lo_1", territoryId: "93618", occurredAt: at(`${day}10:00:00Z`) },
        { type: COUNTED_EVENTS.leadCreated, userId: "lo_2", territoryId: "93618", occurredAt: at(`${day}11:00:00Z`) },
        { type: COUNTED_EVENTS.leadContacted, userId: "lo_1", occurredAt: at(`${day}11:30:00Z`) },
        { type: COUNTED_EVENTS.appointmentBooked, userId: "lo_1", occurredAt: at(`${day}12:00:00Z`) },
        { type: COUNTED_EVENTS.applicationCompleted, userId: "lo_1", territoryId: "93618", occurredAt: at(`${day}13:00:00Z`) },
        { type: COUNTED_EVENTS.loanFunded, userId: "lo_1", territoryId: "93618", amountCents: 40_000_000, occurredAt: at(`${day}14:00:00Z`) },
        { type: COUNTED_EVENTS.loanFunded, userId: "lo_2", territoryId: "90210", amountCents: 65_000_000, occurredAt: at(`${day}15:00:00Z`) },
        { type: COUNTED_EVENTS.cerebroPrompt, userId: "lo_2", occurredAt: at(`${day}16:00:00Z`) },
        { type: COUNTED_EVENTS.territoryViewed, territoryId: "93618", occurredAt: at(`${day}08:00:00Z`) },
        { type: COUNTED_EVENTS.territoryViewed, territoryId: "93618", occurredAt: at(`${day}08:05:00Z`) },
        { type: COUNTED_EVENTS.subscriptionStarted, userId: "lo_1", amountCents: 29_900, occurredAt: at(`${day}09:30:00Z`) },
        { type: COUNTED_EVENTS.subscriptionStarted, userId: "lo_2", amountCents: 49_900, occurredAt: at(`${day}09:40:00Z`) },
        { type: COUNTED_EVENTS.subscriptionCancelled, userId: "lo_3", amountCents: 29_900, occurredAt: at(`${day}20:00:00Z`) },
        // Not counted anywhere: an event type the rollups do not know.
        { type: "site.preview.opened", userId: "lo_9", territoryId: "10001", amountCents: 999, occurredAt: at(`${day}21:00:00Z`) },
      ];
      for (const overrides of events) await recordEvent(client, event(overrides));
    };
    const snapshot = async () => ({
      users: (await client.query("select user_id, logins, leads_created, contacts, appointments, applications, funded_loans, ai_interactions from user_daily_metrics where metric_date = '2026-11-10' order by user_id")).rows,
      territories: (await client.query("select territory_id, views, leads, applications, fundings, funded_amount_cents::text as funded_amount_cents from territory_daily_metrics where metric_date = '2026-11-10' order by territory_id")).rows,
      revenue: (await client.query("select subscriptions_started, subscriptions_cancelled, mrr_change_cents::text as mrr_change_cents from revenue_daily_metrics where metric_date = '2026-11-10'")).rows,
    });

    it("counts each loan officer's and each ZIP code's day, and nets cancelled plans out of revenue", async () => {
      await seedDay();
      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "UTC"));
      const result = await snapshot();
      assert.deepEqual(result.users, [
        { user_id: "lo_1", logins: 2, leads_created: 1, contacts: 1, appointments: 1, applications: 1, funded_loans: 1, ai_interactions: 0 },
        { user_id: "lo_2", logins: 0, leads_created: 1, contacts: 0, appointments: 0, applications: 0, funded_loans: 1, ai_interactions: 1 },
      ]);
      assert.deepEqual(result.territories, [
        { territory_id: "90210", views: 0, leads: 0, applications: 0, fundings: 1, funded_amount_cents: "65000000" },
        { territory_id: "93618", views: 2, leads: 2, applications: 1, fundings: 1, funded_amount_cents: "40000000" },
      ]);
      // Two plans started (299 + 499), one cancelled (299). Funded loan amounts are not revenue.
      assert.deepEqual(result.revenue, [{ subscriptions_started: 2, subscriptions_cancelled: 1, mrr_change_cents: "49900" }]);
    });

    it("gives the same rows however often a day is rebuilt, and drops a row whose events are gone", async () => {
      await seedDay();
      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "UTC"));
      const first = await snapshot();
      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "UTC"));
      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "UTC"));
      assert.deepEqual(await snapshot(), first);

      await client.query("delete from events where user_id = 'lo_2'");
      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "UTC"));
      const after = await snapshot();
      assert.deepEqual(after.users.map((row) => (row as { user_id: string }).user_id), ["lo_1"]);
      assert.deepEqual(after.territories.map((row) => (row as { territory_id: string }).territory_id), ["93618"]);
    });

    it("puts an evening event on that evening's day in the reporting time zone", async () => {
      // 9pm Eastern on 10 November is already 11 November in UTC.
      await recordEvent(client, event({ type: COUNTED_EVENTS.userLogin, userId: "lo_1", occurredAt: at("2026-11-11T02:00:00Z") }));
      const loginsOn = (day: string) => count("select coalesce(sum(logins), 0) as n from user_daily_metrics where metric_date = $1::date", [day]);

      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "America/New_York"));
      await client.transaction((tx) => rebuildDay(tx, "2026-11-11", "America/New_York"));
      assert.equal(await loginsOn("2026-11-10"), 1);
      assert.equal(await loginsOn("2026-11-11"), 0);

      await client.transaction((tx) => rebuildDay(tx, "2026-11-10", "UTC"));
      await client.transaction((tx) => rebuildDay(tx, "2026-11-11", "UTC"));
      assert.equal(await loginsOn("2026-11-10"), 0);
      assert.equal(await loginsOn("2026-11-11"), 1);
    });

    // One fixed "now" for the fixtures, the runs and the expectations, so a test that happens
    // to run across midnight cannot disagree with itself about which day is yesterday.
    const now = new Date("2026-11-20T15:00:00Z");
    const daysAgo = (days: number, hour = 12) => new Date(Date.UTC(2026, 10, 20 - days, hour));
    const dayOf = (date: Date) => date.toISOString().slice(0, 10);

    it("works through every unprocessed day up to yesterday, then picks up events that arrive late", async () => {
      for (const days of [5, 3, 1, 0]) await recordEvent(client, event({ type: COUNTED_EVENTS.userLogin, userId: "lo_1", occurredAt: daysAgo(days, 0) }), now);

      const first = await runAggregation(client, { now });
      assert.equal(first.ran, true);
      // From the first event's day through yesterday. Today is not finished, so it is not rolled up.
      assert.deepEqual(first.days, [5, 4, 3, 2, 1].map((days) => dayOf(daysAgo(days))));
      assert.equal(first.through, dayOf(daysAgo(1)));
      assert.equal(await count("select count(*) as n from user_daily_metrics"), 3);
      assert.equal(await count("select count(*) as n from user_daily_metrics where metric_date = '2026-11-20'"), 0);

      // An event for two days ago is recorded late. The next run rebuilds the trailing days and finds it.
      await recordEvent(client, event({ type: COUNTED_EVENTS.userLogin, userId: "lo_2", occurredAt: daysAgo(2) }), now);
      const second = await runAggregation(client, { now });
      assert.deepEqual(second.days, [2, 1].map((days) => dayOf(daysAgo(days))));
      assert.equal(await count("select count(*) as n from user_daily_metrics where user_id = 'lo_2'"), 1);
      // The watermark never moves backwards.
      const state = await client.query<{ day: string }>("select last_processed_date::text as day from aggregation_state where pipeline = $1", [AGGREGATION_PIPELINE]);
      assert.equal(state.rows[0].day, dayOf(daysAgo(1)));
    });

    it("always moves past the watermark, even when one run may rebuild a single day", async () => {
      for (const days of [4, 3, 2, 1]) await recordEvent(client, event({ type: COUNTED_EVENTS.userLogin, userId: "lo_1", occurredAt: daysAgo(days) }), now);
      // A lookback as long as the batch would rebuild the same day on every run and never advance.
      const options = { now, maxDays: 1, lookbackDays: 2 };
      const runs = [];
      for (let run = 0; run < 5; run += 1) runs.push(await runAggregation(client, options));
      assert.deepEqual(
        runs.map((result) => result.days),
        [[dayOf(daysAgo(4))], [dayOf(daysAgo(3))], [dayOf(daysAgo(2))], [dayOf(daysAgo(1))], [dayOf(daysAgo(1))]],
      );
      assert.equal(runs.at(-1)?.through, dayOf(daysAgo(1)));
      assert.equal(await count("select count(*) as n from user_daily_metrics"), 4);
    });

    it("does nothing, and says so, when there are no events", async () => {
      assert.deepEqual(await runAggregation(client), { ran: true, days: [], through: null });
    });
  });

  describe("partitions and the keep period", () => {
    const november = new Date("2026-11-15T12:00:00Z");

    it("creates this month and the months ahead once, across a year end", async () => {
      assert.deepEqual(await ensureEventPartitions(client, { now: november, monthsAhead: 3 }), [
        "events_y2026m11",
        "events_y2026m12",
        "events_y2027m01",
        "events_y2027m02",
      ]);
      assert.deepEqual(await ensureEventPartitions(client, { now: november, monthsAhead: 3 }), []);
      // A month later, only the one new month is missing.
      assert.deepEqual(await ensureEventPartitions(client, { now: new Date("2026-12-01T00:00:00Z"), monthsAhead: 3 }), ["events_y2027m03"]);
      assert.deepEqual(partitionFor(2026 * 12 + 11), { name: "events_y2026m12", index: 2026 * 12 + 11, from: "2026-12-01 00:00:00+00", to: "2027-01-01 00:00:00+00" });
    });

    it("routes each event to its month, on the exact boundary too", async () => {
      await ensureEventPartitions(client, { now: november, monthsAhead: 1 });
      const fixed = new Date("2026-12-31T00:00:00Z");
      await recordEvent(client, event({ occurredAt: new Date("2026-11-30T23:59:59.999Z") }), fixed);
      await recordEvent(client, event({ occurredAt: new Date("2026-12-01T00:00:00.000Z") }), fixed);
      assert.equal(await count("select count(*) as n from events_y2026m11"), 1);
      assert.equal(await count("select count(*) as n from events_y2026m12"), 1);
      assert.equal(await count("select count(*) as n from events_default"), 0);
    });

    it("moves events that were recorded before their month had a partition into the new partition", async () => {
      // No partitions yet: both events wait in the default partition.
      const fixed = new Date("2026-11-20T00:00:00Z");
      await recordEvent(client, event({ userId: "lo_1", occurredAt: new Date("2026-11-03T10:00:00Z") }), fixed);
      await recordEvent(client, event({ userId: "lo_2", occurredAt: new Date("2026-10-28T10:00:00Z") }), fixed);
      assert.equal(await count("select count(*) as n from events_default"), 2);

      assert.deepEqual(await ensureEventPartitions(client, { now: november, monthsAhead: 0 }), ["events_y2026m11"]);
      assert.equal(await count("select count(*) as n from events_y2026m11 where user_id = 'lo_1'"), 1);
      // October has no partition and is not being created: its event stays where it was.
      assert.equal(await count("select count(*) as n from events_default where user_id = 'lo_2'"), 1);
      assert.equal(await count("select count(*) as n from events"), 2);
      // The moved partition has the parent's indexes and still accepts new rows.
      await recordEvent(client, event({ occurredAt: new Date("2026-11-04T10:00:00Z") }), fixed);
      assert.equal(await count("select count(*) as n from events_y2026m11"), 2);
      assert.equal(await count("select count(*) as n from pg_indexes where tablename = 'events_y2026m11'"), 4);
    });

    it("drops a month past the keep period only once every event in it has been delivered", async () => {
      const fixed = new Date("2026-11-15T12:00:00Z");
      await ensureEventPartitions(client, { now: new Date("2026-08-01T00:00:00Z"), monthsAhead: 3 });
      const old = await recordEvent(client, event({ idempotencyKey: "august", occurredAt: new Date("2026-08-10T10:00:00Z") }), fixed);
      await recordEvent(client, event({ idempotencyKey: "october", occurredAt: new Date("2026-10-10T10:00:00Z") }), fixed);

      // Keep two months: November (current), October and September stay; August is past it.
      const held = await dropExpiredPartitions(client, { retainMonths: 2, now: fixed });
      assert.deepEqual(held, { dropped: [], held: [{ name: "events_y2026m08", undelivered: 1 }] });
      assert.equal(await count("select count(*) as n from events where id = $1::uuid", [old.eventId]), 1);

      // Delivered: now the month can go, and its idempotency key with it.
      const batch = await claimOutboxBatch(client, "worker-a", 10);
      await markPublished(client, "worker-a", batch.map((message) => message.id));
      const dropped = await dropExpiredPartitions(client, { retainMonths: 2, now: fixed });
      assert.deepEqual(dropped, { dropped: ["events_y2026m08"], held: [] });
      assert.deepEqual((await listEventPartitions(client)).map((partition) => partition.name), ["events_y2026m09", "events_y2026m10", "events_y2026m11"]);
      assert.equal(await count("select count(*) as n from events"), 1);
      assert.equal(await count("select count(*) as n from event_keys where idempotency_key = 'august'"), 0);
      assert.equal(await count("select count(*) as n from event_keys where idempotency_key = 'october'"), 1);
      // The delivered outbox row is kept for its own keep period.
      assert.equal(await count("select count(*) as n from event_outbox"), 2);
    });
  });
});
