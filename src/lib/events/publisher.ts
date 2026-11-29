import type { EventPublisher, OutboxMessage, PublishOutcome } from "./types";

/**
 * Publishes outbox rows to an Amazon EventBridge event bus.
 *
 * EventBridge accepts at most 10 entries and 256 KB per request, and it can accept some entries
 * of a request and refuse others: the answer has one result per entry, in order. Each row is
 * marked by its own result, never by whether the request as a whole came back.
 */

export interface EventBridgeEntry {
  EventBusName: string;
  Source: string;
  DetailType: string;
  Detail: string;
  Time: Date;
}

export interface EventBridgeResultEntry {
  EventId?: string;
  ErrorCode?: string;
  ErrorMessage?: string;
}

/**
 * Sends one request. The default uses the AWS SDK; tests pass their own. `signal` is aborted
 * when the request has taken too long, so the connection is closed and not left hanging.
 */
export type PutEvents = (entries: EventBridgeEntry[], signal?: AbortSignal) => Promise<{ Entries?: EventBridgeResultEntry[] }>;

export interface EventBridgePublisherOptions {
  /** The bus name or its ARN. */
  busName: string;
  /** The `source` on every entry, for example `ypnus.app`. Rules and the IAM policy match on it. */
  source: string;
  region?: string;
  putEvents?: PutEvents;
  /** The longest one request may take, the SDK's own retries included. Default 20 seconds. */
  sendTimeoutMs?: number;
}

const MAX_ENTRIES = 10;
/** Under the 256 KB limit, leaving room for the request's own framing. */
const MAX_REQUEST_BYTES = 240 * 1024;
const DEFAULT_SEND_TIMEOUT_MS = 20_000;

/**
 * Runs one send with a deadline. The SDK sets no time limit of its own, and a connection that
 * stays open without answering would otherwise hold the outbox worker for good: its next pass
 * is only scheduled when this one returns. Past the deadline the request is aborted and fails
 * like any other, so the rows go back in the queue.
 */
async function withDeadline<T>(ms: number, send: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error("The event bus did not answer in time."), { name: "TimeoutError" }));
    }, ms);
  });
  try {
    return await Promise.race([send(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** The size EventBridge counts for one entry: its text fields, plus 14 bytes for the time. */
function entryBytes(entry: EventBridgeEntry): number {
  return 14 + Buffer.byteLength(entry.Source, "utf8") + Buffer.byteLength(entry.DetailType, "utf8") + Buffer.byteLength(entry.Detail, "utf8");
}

export function createEventBridgePublisher(options: EventBridgePublisherOptions): EventPublisher {
  let sender = options.putEvents;
  const sendTimeoutMs = Math.max(1, options.sendTimeoutMs ?? DEFAULT_SEND_TIMEOUT_MS);
  const putEvents = (entries: EventBridgeEntry[]) =>
    withDeadline(sendTimeoutMs, async (signal) => {
      // The SDK is loaded on first use, so a server that publishes nothing never loads it.
      if (!sender) {
        const { EventBridgeClient, PutEventsCommand } = await import("@aws-sdk/client-eventbridge");
        const client = new EventBridgeClient({ region: options.region, maxAttempts: 3 });
        sender = (batch, abortSignal) => client.send(new PutEventsCommand({ Entries: batch }), { abortSignal });
      }
      return sender(entries, signal);
    });

  return {
    async publish(messages: OutboxMessage[]): Promise<PublishOutcome[]> {
      const outcomes: PublishOutcome[] = [];
      let chunk: Array<{ message: OutboxMessage; entry: EventBridgeEntry }> = [];
      let chunkBytes = 0;

      const flush = async () => {
        if (chunk.length === 0) return;
        const sending = chunk;
        chunk = [];
        chunkBytes = 0;
        try {
          const answer = await putEvents(sending.map((item) => item.entry));
          const results = answer.Entries ?? [];
          sending.forEach((item, index) => {
            const result = results[index];
            if (result?.EventId) outcomes.push({ id: item.message.id, ok: true });
            else outcomes.push({ id: item.message.id, ok: false, error: result?.ErrorCode ?? "no_result" });
          });
        } catch (error) {
          // The whole request failed (network, throttling after the SDK's own retries, permissions).
          const name = error instanceof Error ? error.name : "request_failed";
          for (const item of sending) outcomes.push({ id: item.message.id, ok: false, error: name });
        }
      };

      for (const message of messages) {
        const entry: EventBridgeEntry = {
          EventBusName: options.busName,
          Source: options.source,
          DetailType: message.eventType,
          Detail: JSON.stringify(message.envelope),
          Time: new Date(message.eventTime),
        };
        const bytes = entryBytes(entry);
        if (bytes > MAX_REQUEST_BYTES) {
          // Can never be sent, however often it is retried.
          outcomes.push({ id: message.id, ok: false, error: "entry_too_large" });
          continue;
        }
        if (chunk.length === MAX_ENTRIES || chunkBytes + bytes > MAX_REQUEST_BYTES) await flush();
        chunk.push({ message, entry });
        chunkBytes += bytes;
      }
      await flush();
      return outcomes;
    },
  };
}
