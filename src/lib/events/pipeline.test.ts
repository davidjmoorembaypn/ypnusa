import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { runSchemaMigrations } from "@/lib/persistence/schema";
import type { SqlClient } from "@/lib/persistence/sql-client";
import { createPgliteClient, withOutageSwitch } from "@/lib/repositories/test-support";
import { EventPipeline, eventPipelineStatus, resolveEventSettings } from "./pipeline";
import { createEventBridgePublisher, type EventBridgeEntry } from "./publisher";
import { recordEvent } from "./record";
import type { EventEnvelope, EventPublisher, OutboxMessage } from "./types";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;

describe("event pipeline settings", () => {
  it("is off with nothing set, and stays off without a database", () => {
    const none = resolveEventSettings(env({}));
    assert.deepEqual(none.workers, []);
    assert.equal(none.recording, false);
    assert.deepEqual(none.warnings, []);
    assert.equal(none.source, "ypnus.app");
    assert.equal(none.timeZone, "UTC");
    assert.equal(none.retentionMonths, null);

    const noDatabase = resolveEventSettings(env({ YPN_EVENT_WORKERS: "all", YPN_EVENT_BUS: "ypnusa-events" }));
    assert.deepEqual(noDatabase.workers, []);
    assert.equal(noDatabase.warnings.length, 1);
  });

  it("starts the workers that are named, and the outbox only when it has a bus to publish to", () => {
    const database = { DATABASE_URL: "postgres://example" };
    assert.deepEqual(resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "all", YPN_EVENT_BUS: "ypnusa-events" })).workers, [
      "outbox",
      "metrics",
      "maintenance",
    ]);
    assert.deepEqual(resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: " Metrics , maintenance " })).workers, ["metrics", "maintenance"]);

    const noBus = resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "outbox,metrics" }));
    assert.deepEqual(noBus.workers, ["metrics"]);
    assert.match(noBus.warnings[0], /YPN_EVENT_BUS/);

    // The outbox alone, with no bus: nothing can be published, but events are still recorded and wait.
    const onlyOutbox = resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "outbox" }));
    assert.deepEqual({ workers: onlyOutbox.workers, recording: onlyOutbox.recording }, { workers: [], recording: true });
    assert.equal(resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "outbox", YPN_EVENT_RECORDING: "off" })).recording, false);

    const typo = resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "metric,maintenance" }));
    assert.deepEqual(typo.workers, ["maintenance"]);
    assert.match(typo.warnings[0], /"metric"/);
  });

  it("keeps every month unless a valid keep period is set together with the maintenance worker", () => {
    const base = { DATABASE_URL: "postgres://example", YPN_EVENT_WORKERS: "maintenance" };
    assert.equal(resolveEventSettings(env({ ...base, YPN_EVENT_RETENTION_MONTHS: "12" })).retentionMonths, 12);
    for (const bad of ["0", "-3", "1.5", "forever"]) {
      const settings = resolveEventSettings(env({ ...base, YPN_EVENT_RETENTION_MONTHS: bad }));
      assert.equal(settings.retentionMonths, null, bad);
      assert.equal(settings.warnings.length, 1, bad);
    }
    const noMaintenance = resolveEventSettings(env({ DATABASE_URL: "postgres://example", YPN_EVENT_WORKERS: "metrics", YPN_EVENT_RETENTION_MONTHS: "12" }));
    assert.equal(noMaintenance.retentionMonths, null);
  });

  it("records the app's events whenever a worker runs, unless recording is set on its own", () => {
    const database = { DATABASE_URL: "postgres://example" };
    assert.equal(resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "metrics" })).recording, true);
    assert.equal(resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "metrics", YPN_EVENT_RECORDING: "off" })).recording, false);
    // Recording with no worker: events are stored and wait for a worker to be switched on.
    const recordOnly = resolveEventSettings(env({ ...database, YPN_EVENT_RECORDING: "on" }));
    assert.deepEqual({ workers: recordOnly.workers, recording: recordOnly.recording }, { workers: [], recording: true });

    const noDatabase = resolveEventSettings(env({ YPN_EVENT_RECORDING: "on" }));
    assert.equal(noDatabase.recording, false);
    assert.equal(noDatabase.warnings.length, 1);
    const typo = resolveEventSettings(env({ ...database, YPN_EVENT_WORKERS: "metrics", YPN_EVENT_RECORDING: "yes" }));
    assert.equal(typo.recording, true);
    assert.equal(typo.warnings.length, 1);
  });

  it("falls back to UTC for a time zone name that does not exist", () => {
    assert.equal(resolveEventSettings(env({ YPN_METRICS_TIMEZONE: "America/New_York" })).timeZone, "America/New_York");
    const bad = resolveEventSettings(env({ YPN_METRICS_TIMEZONE: "Eastern-ish" }));
    assert.equal(bad.timeZone, "UTC");
    assert.equal(bad.warnings.length, 1);
  });

  it("reports nothing running when the pipeline was never started", () => {
    assert.deepEqual(eventPipelineStatus().workers, []);
    assert.equal(eventPipelineStatus().ready, false);
  });
});

describe("event bus publisher", () => {
  const envelope: EventEnvelope = {
    id: "00000000-0000-0000-0000-000000000000",
    type: "lead.created",
    time: "2026-11-20T15:04:05.000Z",
    source: "web",
    userId: null,
    accountId: null,
    entityType: null,
    entityId: null,
    territoryId: null,
    amountCents: null,
    payload: {},
  };
  const messages = (count: number, payload: EventEnvelope["payload"] = {}): OutboxMessage[] =>
    Array.from({ length: count }, (_, index) => ({
      id: String(index + 1),
      eventId: envelope.id,
      eventType: "lead.created",
      eventTime: envelope.time,
      envelope: { ...envelope, payload },
      attemptCount: 1,
    }));

  it("sends at most 10 entries per request, addressed to the bus with the configured source", async () => {
    const requests: EventBridgeEntry[][] = [];
    const publisher = createEventBridgePublisher({
      busName: "ypnusa-events",
      source: "ypnus.app",
      putEvents: async (entries) => {
        requests.push(entries);
        return { Entries: entries.map(() => ({ EventId: "evt" })) };
      },
    });
    const outcomes = await publisher.publish(messages(25));
    assert.deepEqual(requests.map((request) => request.length), [10, 10, 5]);
    assert.equal(outcomes.length, 25);
    assert.ok(outcomes.every((outcome) => outcome.ok));
    const [entry] = requests[0];
    assert.equal(entry.EventBusName, "ypnusa-events");
    assert.equal(entry.Source, "ypnus.app");
    assert.equal(entry.DetailType, "lead.created");
    assert.deepEqual(JSON.parse(entry.Detail), envelope);
    assert.equal(entry.Time.toISOString(), envelope.time);
  });

  it("keeps a request under the size limit by sending fewer entries", async () => {
    const requests: EventBridgeEntry[][] = [];
    const publisher = createEventBridgePublisher({
      busName: "bus",
      source: "ypnus.app",
      putEvents: async (entries) => {
        requests.push(entries);
        return { Entries: entries.map(() => ({ EventId: "evt" })) };
      },
    });
    // About 50 KB each: four fit in a request, the fifth starts the next one.
    await publisher.publish(messages(6, { filler: "x".repeat(50 * 1024) }));
    assert.deepEqual(requests.map((request) => request.length), [4, 2]);
    for (const request of requests) {
      const bytes = request.reduce((sum, entry) => sum + Buffer.byteLength(entry.Detail) + entry.Source.length + entry.DetailType.length + 14, 0);
      assert.ok(bytes <= 256 * 1024);
    }
  });

  it("answers for each entry on its own when the bus accepts some and refuses others", async () => {
    const publisher = createEventBridgePublisher({
      busName: "bus",
      source: "ypnus.app",
      putEvents: async () => ({ Entries: [{ EventId: "a" }, { ErrorCode: "ThrottlingException", ErrorMessage: "slow down" }, { EventId: "c" }] }),
    });
    assert.deepEqual(await publisher.publish(messages(3)), [
      { id: "1", ok: true },
      { id: "2", ok: false, error: "ThrottlingException" },
      { id: "3", ok: true },
    ]);
  });

  it("fails every entry of a request that could not be sent, by error name only, and still sends the next request", async () => {
    let call = 0;
    const publisher = createEventBridgePublisher({
      busName: "bus",
      source: "ypnus.app",
      putEvents: async (entries) => {
        call += 1;
        if (call === 1) throw Object.assign(new Error("User is not authorized to perform events:PutEvents on resource arn:aws:..."), { name: "AccessDeniedException" });
        return { Entries: entries.map(() => ({ EventId: "evt" })) };
      },
    });
    const outcomes = await publisher.publish(messages(12));
    assert.deepEqual(outcomes.slice(0, 10).map((outcome) => outcome.error), Array(10).fill("AccessDeniedException"));
    assert.deepEqual(outcomes.slice(10), [
      { id: "11", ok: true },
      { id: "12", ok: true },
    ]);
  });

  it("gives up on a request the bus never answers, closes it, and fails its entries so they are retried", async () => {
    let aborted = false;
    const publisher = createEventBridgePublisher({
      busName: "bus",
      source: "ypnus.app",
      sendTimeoutMs: 20,
      // A connection that stays open and never answers.
      putEvents: (_entries, signal) =>
        new Promise(() => {
          signal?.addEventListener("abort", () => (aborted = true));
        }),
    });
    const started = Date.now();
    assert.deepEqual(await publisher.publish(messages(2)), [
      { id: "1", ok: false, error: "TimeoutError" },
      { id: "2", ok: false, error: "TimeoutError" },
    ]);
    assert.ok(Date.now() - started < 2_000);
    assert.equal(aborted, true);
  });

  it("never sends an entry that is over the limit on its own", async () => {
    let sent = 0;
    const publisher = createEventBridgePublisher({
      busName: "bus",
      source: "ypnus.app",
      putEvents: async (entries) => {
        sent += entries.length;
        return { Entries: entries.map(() => ({ EventId: "evt" })) };
      },
    });
    assert.deepEqual(await publisher.publish(messages(1, { filler: "x".repeat(300 * 1024) })), [{ id: "1", ok: false, error: "entry_too_large" }]);
    assert.equal(sent, 0);
  });
});

describe("event pipeline workers", () => {
  let client: SqlClient;
  const published: OutboxMessage[] = [];
  const publisher: EventPublisher = {
    async publish(batch) {
      published.push(...batch);
      return batch.map((message) => ({ id: message.id, ok: true }));
    },
  };
  const settings = (overrides: Record<string, string> = {}) =>
    resolveEventSettings(env({ DATABASE_URL: "postgres://example", YPN_EVENT_WORKERS: "all", YPN_EVENT_BUS: "ypnusa-events", ...overrides }));
  const lines: string[] = [];
  /** A pipeline on the shared in-process database. Its `stop` is never called: it would close that database. */
  const pipeline = (overrides: Record<string, string> = {}) =>
    new EventPipeline({ settings: settings(overrides), connect: async () => client, publisher, log: (line) => lines.push(line), workerId: "test-worker" });

  before(async () => {
    client = await createPgliteClient();
    await runSchemaMigrations(client);
  });
  after(() => client.close());

  it("prepares this month's partition on first use, publishes what is waiting and reports the queue", async () => {
    const workers = pipeline();
    assert.equal(workers.status().ready, false);
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await recordEvent(client, { idempotencyKey: "a", type: "user.login", source: "web", userId: "lo_1", occurredAt: yesterday });
    await recordEvent(client, { idempotencyKey: "b", type: "lead.created", source: "web", userId: "lo_1", occurredAt: yesterday });

    await workers.runHousekeepingPass();
    assert.equal(workers.status().ready, true);
    assert.equal(workers.status().pending, 2);
    assert.equal(workers.status().lastPublishedAt, null);

    assert.equal(await workers.runOutboxPass(), 2);
    assert.equal(published.length, 2);
    await workers.runHousekeepingPass();
    assert.deepEqual(
      { pending: workers.status().pending, dead: workers.status().dead, oldest: workers.status().oldestPendingSeconds },
      { pending: 0, dead: 0, oldest: null },
    );
    assert.ok(workers.status().lastPublishedAt);

    await workers.runMetricsPass();
    assert.equal(workers.status().metricsThrough, yesterday.toISOString().slice(0, 10));
    const rollup = await client.query<{ logins: number; leads_created: number }>("select logins, leads_created from user_daily_metrics where user_id = 'lo_1'");
    assert.deepEqual(rollup.rows, [{ logins: 1, leads_created: 1 }]);

    await workers.runMaintenancePass();
    const partitions = await client.query<{ n: string }>("select count(*) as n from pg_inherits join pg_class parent on parent.oid = inhparent where parent.relname = 'events'");
    // The default partition, this month, and three months ahead.
    assert.equal(Number(partitions.rows[0].n), 5);
  });

  it("puts dead rows back in the queue at start when asked to replay", async () => {
    await recordEvent(client, { idempotencyKey: "dead-one", type: "lead.created", source: "web" });
    await client.query("update event_outbox set status = 'dead', attempt_count = 8 where status = 'pending'");
    const before = published.length;

    const plain = pipeline();
    assert.equal(await plain.runOutboxPass(), 0);

    const replaying = pipeline({ YPN_EVENT_REPLAY_DEAD: "true" });
    assert.equal(await replaying.runOutboxPass(), 1);
    assert.equal(published.length, before + 1);
    assert.ok(lines.some((line) => line.includes("replay: 1 dead")));
  });

  it("stays quiet and retries later when the database cannot be reached", async () => {
    const down = new EventPipeline({
      settings: settings(),
      connect: async () => {
        throw Object.assign(new Error("connect ECONNREFUSED 10.0.0.5:5432"), { name: "ConnectionError" });
      },
      publisher,
      log: (line) => lines.push(line),
    });
    assert.equal(await down.runOutboxPass(), 0);
    await down.runMetricsPass();
    assert.equal(down.status().ready, false);
    // The log names the kind of error, never the address.
    assert.ok(lines.some((line) => line.includes("ConnectionError")));
    assert.ok(!lines.some((line) => line.includes("10.0.0.5")));
  });
});

describe("recording the app's events in the background", () => {
  let client: SqlClient;
  /** The shared in-process database, with a `close` that leaves it open for the next test. */
  let shared: SqlClient;
  const lines: string[] = [];
  const settings = resolveEventSettings(env({ DATABASE_URL: "postgres://example", YPN_EVENT_RECORDING: "on" }));
  const count = async (sql: string) => Number((await client.query<{ n: string }>(sql)).rows[0].n);

  before(async () => {
    client = await createPgliteClient();
    await runSchemaMigrations(client);
    shared = { ...client, close: async () => undefined };
  });
  after(() => client.close());

  it("writes what the app emits, in order, with the time it happened and a key of its own", async () => {
    const recorder = new EventPipeline({ settings, connect: async () => shared, log: (line) => lines.push(line) });
    recorder.start();
    const happened = new Date(Date.now() - 60_000);
    recorder.record({ type: "user.login", source: "web", userId: "lo_1", occurredAt: happened });
    recorder.record({ idempotencyKey: "lead.created:lead_1", type: "lead.created", source: "intake", userId: "lo_1", territoryId: "93618" });
    // The same lead again: recorded once.
    recorder.record({ idempotencyKey: "lead.created:lead_1", type: "lead.created", source: "intake", userId: "lo_1", territoryId: "93618" });
    await recorder.flush();

    const stored = await client.query<{ event_type: string; idempotency_key: string; event_time: Date }>(
      "select event_type, idempotency_key, event_time from events order by recorded_at, event_type desc",
    );
    assert.deepEqual(stored.rows.map((row) => row.event_type), ["user.login", "lead.created"]);
    assert.match(stored.rows[0].idempotency_key, /^auto:[0-9a-f-]{36}$/);
    assert.equal(new Date(stored.rows[0].event_time).toISOString(), happened.toISOString());
    assert.equal(await count("select count(*) as n from event_outbox where status = 'pending'"), 2);
    assert.deepEqual({ queued: recorder.status().queued, dropped: recorder.status().dropped, recording: recorder.status().recording }, { queued: 0, dropped: 0, recording: true });
    await recorder.stop();
  });

  it("drops an event that is refused, says so by field only, and still records the ones after it", async () => {
    await client.exec("truncate events, event_keys, event_outbox");
    const recorder = new EventPipeline({ settings, connect: async () => shared, log: (line) => lines.push(line) });
    recorder.start();
    recorder.record({ type: "lead.created", source: "intake", payload: { contact: "borrower@example.com" } });
    recorder.record({ type: "user.login", source: "web", userId: "lo_1" });
    await recorder.flush();
    assert.equal(await count("select count(*) as n from events"), 1);
    assert.equal(recorder.status().dropped, 1);
    assert.ok(lines.some((line) => line.includes("refused a lead.created event")));
    assert.ok(!lines.some((line) => line.includes("borrower@example.com")));
    await recorder.stop();
  });

  it("holds events while the database is unreachable and writes them when it is back", async () => {
    await client.exec("truncate events, event_keys, event_outbox");
    let down = true;
    const recorder = new EventPipeline({
      settings,
      connect: async () => {
        if (down) throw Object.assign(new Error("connect ECONNREFUSED"), { name: "ConnectionError" });
        return shared;
      },
      log: (line) => lines.push(line),
      reconnectAfterMs: 0,
    });
    recorder.start();
    recorder.record({ type: "user.login", source: "web", userId: "lo_1" });
    recorder.record({ type: "user.login", source: "web", userId: "lo_2" });
    await recorder.flush();
    assert.equal(recorder.status().queued, 2);
    assert.equal(await count("select count(*) as n from events"), 0);

    down = false;
    await recorder.flush();
    assert.equal(recorder.status().queued, 0);
    assert.equal(await count("select count(*) as n from events"), 2);
    await recorder.stop();
  });

  it("keeps every queued event through an outage that starts after it connected, however many retries that takes", async () => {
    await client.exec("truncate events, event_keys, event_outbox");
    const database = withOutageSwitch(shared);
    const recorder = new EventPipeline({ settings, connect: async () => database, log: (line) => lines.push(line) });
    recorder.start();
    recorder.record({ type: "user.login", source: "web", userId: "lo_1" });
    await recorder.flush();
    assert.equal(await count("select count(*) as n from events"), 1);

    // Connected, and then the database goes away (asleep, restarting, a dropped connection).
    database.down = true;
    recorder.record({ type: "user.login", source: "web", userId: "lo_2" });
    recorder.record({ type: "user.login", source: "web", userId: "lo_3" });
    for (let attempt = 0; attempt < 12; attempt += 1) await recorder.flush();
    assert.deepEqual({ queued: recorder.status().queued, dropped: recorder.status().dropped }, { queued: 2, dropped: 0 });

    database.down = false;
    await recorder.flush();
    assert.deepEqual({ queued: recorder.status().queued, dropped: recorder.status().dropped }, { queued: 0, dropped: 0 });
    assert.equal(await count("select count(*) as n from events"), 3);
    await recorder.stop();
  });

  it("gives up on an event the database itself keeps refusing, and records the ones behind it", async () => {
    await client.exec("truncate events, event_keys, event_outbox");
    let refusals = 0;
    // The database answers, and refuses this one statement every time (a broken constraint).
    const refusing: SqlClient = {
      ...shared,
      query: ((text: string, params?: unknown[]) => {
        if (params?.includes("lo_poison")) {
          refusals += 1;
          return Promise.reject(Object.assign(new Error("violates check constraint"), { code: "23514" }));
        }
        return shared.query(text, params);
      }) as SqlClient["query"],
    };
    const recorder = new EventPipeline({ settings, connect: async () => refusing, log: (line) => lines.push(line) });
    recorder.start();
    recorder.record({ type: "user.login", source: "web", userId: "lo_poison" });
    recorder.record({ type: "user.login", source: "web", userId: "lo_1" });
    for (let attempt = 0; attempt < 5; attempt += 1) await recorder.flush();
    assert.equal(refusals, 5);
    assert.deepEqual({ queued: recorder.status().queued, dropped: recorder.status().dropped }, { queued: 0, dropped: 1 });
    assert.equal(await count("select count(*) as n from events where user_id = 'lo_1'"), 1);
    assert.ok(lines.some((line) => line.includes("gave up recording a user.login event after 5 tries")));
    await recorder.stop();
  });

  it("keeps at most 1,000 events in memory and counts the rest as dropped", async () => {
    const recorder = new EventPipeline({
      settings,
      connect: async () => {
        throw new Error("down");
      },
      log: () => undefined,
    });
    recorder.start();
    for (let index = 0; index < 1_005; index += 1) recorder.record({ type: "territory.viewed", source: "web", territoryId: "93618" });
    await recorder.flush();
    assert.deepEqual({ queued: recorder.status().queued, dropped: recorder.status().dropped }, { queued: 1_000, dropped: 5 });
    await recorder.stop();
  });

  it("records nothing when recording is off or the pipeline was never started", async () => {
    await client.exec("truncate events, event_keys, event_outbox");
    const off = new EventPipeline({
      settings: resolveEventSettings(env({ DATABASE_URL: "postgres://example", YPN_EVENT_WORKERS: "metrics", YPN_EVENT_RECORDING: "off" })),
      connect: async () => shared,
      log: () => undefined,
    });
    off.start();
    off.record({ type: "user.login", source: "web", userId: "lo_1" });
    await off.flush();
    await off.stop();

    const neverStarted = new EventPipeline({ settings, connect: async () => shared, log: () => undefined });
    neverStarted.record({ type: "user.login", source: "web", userId: "lo_1" });
    await neverStarted.flush();
    assert.equal(await count("select count(*) as n from events"), 0);
  });
});

