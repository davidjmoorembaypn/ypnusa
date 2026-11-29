import os from "node:os";
import { runSchemaMigrations } from "@/lib/persistence/schema";
import { createPgClient, databaseSettings, type SqlClient } from "@/lib/persistence/sql-client";
import { runAggregation } from "./aggregation";
import { outboxStats, processOutboxOnce, purgeDelivered, releaseStuckClaims, requeueDead } from "./outbox";
import { dropExpiredPartitions, ensureEventPartitions } from "./partitions";
import { createEventBridgePublisher } from "./publisher";
import type { EventPublisher } from "./types";

/**
 * Runs the event pipeline's background work inside the server process. See docs/EVENT_PIPELINE.md.
 *
 * Off unless YPN_EVENT_WORKERS names at least one worker and DATABASE_URL is set:
 *
 *   outbox       Publishes recorded events to the event bus (needs YPN_EVENT_BUS).
 *   metrics      Rebuilds the daily rollups, hourly.
 *   maintenance  Creates month partitions ahead of time, removes delivered outbox rows after
 *                90 days, and drops old months when YPN_EVENT_RETENTION_MONTHS is set.
 *
 * Every worker is safe to run on several servers at once: the outbox claims rows with
 * `for update skip locked`, the rollups and partition changes take a database lock. So there is
 * no leader to elect and nothing to schedule from outside.
 *
 * The workers use their own small connection pool with a longer statement timeout, so a long
 * rollup can never take a connection away from a payment.
 */

export type EventWorker = "outbox" | "metrics" | "maintenance";
const ALL_WORKERS: EventWorker[] = ["outbox", "metrics", "maintenance"];

export interface EventPipelineSettings {
  workers: EventWorker[];
  /** EventBridge bus name or ARN. */
  busName: string | null;
  source: string;
  region?: string;
  /** Reporting time zone for the daily rollups. */
  timeZone: string;
  /** Months of events kept in the database. Null: keep everything. */
  retentionMonths: number | null;
  /** Give every dead outbox row a fresh set of attempts when the server starts. */
  replayDead: boolean;
  /** Why a setting was not used as written. */
  warnings: string[];
}

export function resolveEventSettings(env: NodeJS.ProcessEnv = process.env): EventPipelineSettings {
  const warnings: string[] = [];
  const requested = (env.YPN_EVENT_WORKERS ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  let workers: EventWorker[] = [];
  for (const name of requested) {
    if (name === "all") workers = [...ALL_WORKERS];
    else if ((ALL_WORKERS as string[]).includes(name)) workers.push(name as EventWorker);
    else warnings.push(`YPN_EVENT_WORKERS: "${name}" is not outbox, metrics, maintenance or all: ignored.`);
  }
  workers = ALL_WORKERS.filter((name) => workers.includes(name));

  const busName = env.YPN_EVENT_BUS?.trim() || null;
  if (workers.length > 0 && !env.DATABASE_URL?.trim()) {
    warnings.push("YPN_EVENT_WORKERS is set but DATABASE_URL is not: no event worker runs.");
    workers = [];
  }
  if (workers.includes("outbox") && !busName) {
    warnings.push("The outbox worker needs YPN_EVENT_BUS: it is not started, and recorded events wait in the outbox.");
    workers = workers.filter((name) => name !== "outbox");
  }

  let timeZone = env.YPN_METRICS_TIMEZONE?.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    warnings.push(`YPN_METRICS_TIMEZONE="${timeZone}" is not a time zone name: using UTC.`);
    timeZone = "UTC";
  }

  let retentionMonths: number | null = null;
  const rawRetention = env.YPN_EVENT_RETENTION_MONTHS?.trim();
  if (rawRetention) {
    const parsed = Number(rawRetention);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 600) retentionMonths = parsed;
    else warnings.push(`YPN_EVENT_RETENTION_MONTHS="${rawRetention}" is not a whole number of months from 1 to 600: keeping every month.`);
  }
  if (retentionMonths !== null && !workers.includes("maintenance")) {
    warnings.push("YPN_EVENT_RETENTION_MONTHS only takes effect with the maintenance worker: keeping every month.");
    retentionMonths = null;
  }

  return {
    workers,
    busName,
    source: env.YPN_EVENT_SOURCE?.trim() || "ypnus.app",
    region: env.YPN_EVENT_BUS_REGION?.trim() || undefined,
    timeZone,
    retentionMonths,
    replayDead: env.YPN_EVENT_REPLAY_DEAD?.trim().toLowerCase() === "true",
    warnings,
  };
}

/** Counts and times only: never an event, an id or an error message (this is shown in /api/health). */
export interface EventPipelineStatus {
  workers: EventWorker[];
  /** Connected to the database with the tables in place. */
  ready: boolean;
  pending: number | null;
  dead: number | null;
  oldestPendingSeconds: number | null;
  lastPublishedAt: string | null;
  /** The last complete day the rollups have processed. */
  metricsThrough: string | null;
  /** Worker passes that failed since this process started. */
  failures: number;
}

const IDLE_STATUS: EventPipelineStatus = {
  workers: [],
  ready: false,
  pending: null,
  dead: null,
  oldestPendingSeconds: null,
  lastPublishedAt: null,
  metricsThrough: null,
  failures: 0,
};

export interface EventPipelineOptions {
  settings: EventPipelineSettings;
  connect: () => Promise<SqlClient>;
  publisher?: EventPublisher;
  log?: (message: string) => void;
  workerId?: string;
  batchSize?: number;
}

const OUTBOX_IDLE_MS = 2_000;
const OUTBOX_ERROR_MS = 15_000;
/** A claim older than this belongs to a worker that stopped. Far longer than any publish takes. */
const STUCK_CLAIM_SECONDS = 300;
const HOUSEKEEPING_MS = 60_000;
const METRICS_EVERY_MS = 60 * 60 * 1000;
const MAINTENANCE_EVERY_MS = 6 * 60 * 60 * 1000;
const DELIVERED_KEPT_DAYS = 90;
const RECONNECT_AFTER_MS = 30_000;

export class EventPipeline {
  private readonly settings: EventPipelineSettings;
  private readonly connect: () => Promise<SqlClient>;
  private readonly publisher: EventPublisher | null;
  private readonly log: (message: string) => void;
  private readonly workerId: string;
  private readonly batchSize: number;

  private client: SqlClient | null = null;
  private connecting: Promise<SqlClient | null> | null = null;
  private lastConnectAt = Number.NEGATIVE_INFINITY;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private stopped = true;
  private readonly state: EventPipelineStatus;

  constructor(options: EventPipelineOptions) {
    this.settings = options.settings;
    this.connect = options.connect;
    this.log = options.log ?? ((message) => console.log(`[events] ${message}`));
    this.workerId = options.workerId ?? `${os.hostname()}:${process.pid}:${Math.random().toString(36).slice(2, 8)}`;
    this.batchSize = options.batchSize ?? 50;
    this.publisher =
      options.publisher ??
      (this.settings.busName
        ? createEventBridgePublisher({ busName: this.settings.busName, source: this.settings.source, region: this.settings.region })
        : null);
    this.state = { ...IDLE_STATUS, workers: [...this.settings.workers] };
  }

  status(): EventPipelineStatus {
    return { ...this.state, workers: [...this.state.workers] };
  }

  /** Starts the configured workers in the background. Never throws and never blocks. */
  start(): void {
    if (!this.stopped || this.settings.workers.length === 0) return;
    this.stopped = false;
    const has = (worker: EventWorker) => this.settings.workers.includes(worker);
    // Staggered, so a restart does not start every job in the same second as the site itself.
    this.later(5_000, () => this.housekeepingLoop());
    if (has("maintenance")) this.later(15_000, () => this.repeat(MAINTENANCE_EVERY_MS, () => this.runMaintenancePass()));
    if (has("outbox")) this.later(30_000, () => this.outboxLoop());
    if (has("metrics")) this.later(120_000, () => this.repeat(METRICS_EVERY_MS, () => this.runMetricsPass()));
    this.log(`workers started: ${this.settings.workers.join(", ")}`);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    const client = this.client;
    this.client = null;
    this.state.ready = false;
    await client?.close().catch(() => undefined);
  }

  /** One outbox pass. Returns how many rows were claimed. */
  async runOutboxPass(): Promise<number> {
    const client = await this.ready();
    if (!client || !this.publisher) return 0;
    const result = await processOutboxOnce(client, this.publisher, { workerId: this.workerId, batchSize: this.batchSize });
    if (result.published > 0) this.state.lastPublishedAt = new Date().toISOString();
    if (result.retried > 0 || result.dead > 0) {
      this.log(`outbox: ${result.published} published, ${result.retried} to retry, ${result.dead} given up on`);
    }
    return result.claimed;
  }

  async runMetricsPass(): Promise<void> {
    const client = await this.ready();
    if (!client) return;
    const result = await runAggregation(client, { timeZone: this.settings.timeZone });
    if (result.through) this.state.metricsThrough = result.through;
    if (result.days.length > 0) this.log(`metrics: rebuilt ${result.days.length} day(s), through ${result.through}`);
  }

  async runMaintenancePass(): Promise<void> {
    const client = await this.ready();
    if (!client) return;
    const created = await ensureEventPartitions(client);
    if (created.length > 0) this.log(`maintenance: created partitions ${created.join(", ")}`);
    const purged = await purgeDelivered(client, DELIVERED_KEPT_DAYS);
    if (purged > 0) this.log(`maintenance: removed ${purged} delivered outbox row(s) older than ${DELIVERED_KEPT_DAYS} days`);
    if (this.settings.retentionMonths !== null) {
      const retention = await dropExpiredPartitions(client, { retainMonths: this.settings.retentionMonths });
      if (retention.dropped.length > 0) this.log(`maintenance: dropped partitions ${retention.dropped.join(", ")}`);
      for (const held of retention.held) {
        this.log(`maintenance: kept ${held.name} past its keep period: ${held.undelivered} event(s) not delivered yet`);
      }
    }
  }

  /** Takes back abandoned claims and refreshes the queue counts shown in /api/health. */
  async runHousekeepingPass(): Promise<void> {
    const client = await this.ready();
    if (!client) return;
    const released = await releaseStuckClaims(client, STUCK_CLAIM_SECONDS);
    if (released > 0) this.log(`outbox: took back ${released} claim(s) left by a worker that stopped`);
    const stats = await outboxStats(client);
    this.state.pending = stats.pending;
    this.state.dead = stats.dead;
    this.state.oldestPendingSeconds = stats.oldestPendingSeconds;
  }

  /**
   * The database connection, with the tables in place and this month's partition created.
   * Null while the database cannot be reached; tried again after a pause.
   */
  private async ready(): Promise<SqlClient | null> {
    if (this.client) return this.client;
    if (this.connecting) return this.connecting;
    if (Date.now() - this.lastConnectAt < RECONNECT_AFTER_MS) return null;
    this.lastConnectAt = Date.now();
    this.connecting = (async () => {
      let client: SqlClient | null = null;
      try {
        client = await this.connect();
        await runSchemaMigrations(client);
        await ensureEventPartitions(client);
        if (this.settings.replayDead) {
          const replayed = await requeueDead(client);
          this.log(`replay: ${replayed} dead outbox row(s) put back in the queue`);
        }
        this.client = client;
        this.state.ready = true;
        return client;
      } catch (error) {
        await client?.close().catch(() => undefined);
        this.state.ready = false;
        this.log(`could not prepare the database: ${error instanceof Error ? error.name : "error"}`);
        return null;
      } finally {
        this.connecting = null;
      }
    })();
    return this.connecting;
  }

  private later(ms: number, run: () => void): void {
    if (this.stopped) return;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.stopped) run();
    }, ms);
    // A pending pass must never keep the process alive on shutdown.
    timer.unref?.();
    this.timers.add(timer);
  }

  /** Runs `pass`, logs a failure by name only, and reports whether it succeeded. */
  private async guarded(name: string, pass: () => Promise<unknown>): Promise<boolean> {
    try {
      await pass();
      return true;
    } catch (error) {
      this.state.failures += 1;
      this.log(`${name} pass failed: ${error instanceof Error ? error.name : "error"}`);
      return false;
    }
  }

  private repeat(everyMs: number, pass: () => Promise<void>): void {
    void this.guarded("scheduled", pass).finally(() => this.later(everyMs, () => this.repeat(everyMs, pass)));
  }

  private housekeepingLoop(): void {
    void this.guarded("housekeeping", () => this.runHousekeepingPass()).finally(() => this.later(HOUSEKEEPING_MS, () => this.housekeepingLoop()));
  }

  private outboxLoop(): void {
    let claimed = 0;
    void this.guarded("outbox", async () => {
      claimed = await this.runOutboxPass();
    }).then((ok) => {
      // A full batch means more is waiting: go again at once. Otherwise pause.
      const wait = !ok ? OUTBOX_ERROR_MS : claimed >= this.batchSize ? 0 : OUTBOX_IDLE_MS;
      this.later(wait, () => this.outboxLoop());
    });
  }
}

// One instance per process, even when the server loads this module more than once.
const KEY = Symbol.for("ypnusa.event-pipeline");
const holder = globalThis as unknown as Record<symbol, EventPipeline | undefined>;

/** Called once when the server starts. Does nothing unless YPN_EVENT_WORKERS is set. */
export function startEventPipeline(): void {
  if (holder[KEY]) return;
  const settings = resolveEventSettings();
  for (const warning of settings.warnings) console.warn(`[events] ${warning}`);
  const database = databaseSettings();
  if (settings.workers.length === 0 || !database) return;
  const pipeline = new EventPipeline({
    settings,
    // Its own pool: two connections, and room for a rollup to run longer than a web request may.
    connect: () => createPgClient({ ...database, poolSize: 2, statementTimeoutMs: 60_000 }),
  });
  holder[KEY] = pipeline;
  pipeline.start();
}

export function eventPipelineStatus(): EventPipelineStatus {
  return holder[KEY]?.status() ?? { ...IDLE_STATUS };
}
