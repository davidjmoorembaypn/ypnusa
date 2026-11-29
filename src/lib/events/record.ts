import type { SqlExecutor } from "@/lib/persistence/sql-client";
import { EventRejectedError, type EventInput, type RecordedEvent } from "./types";

/**
 * Records one event and queues it for publishing, as a single statement: the idempotency key,
 * the event row and the outbox row are written together or not at all, whether or not the caller
 * is inside a transaction.
 *
 * Pass the transaction of the business write (`client.transaction((tx) => ...)`) so the event
 * exists exactly when that write does. That is the whole point of an outbox: no event for a
 * write that rolled back, and no committed write whose event was lost.
 */
export async function recordEvent(db: SqlExecutor, input: EventInput, now: Date = new Date()): Promise<RecordedEvent> {
  const event = validate(input, now);
  const { rows } = await db.query<{ event_id: string }>(RECORD_SQL, [
    event.idempotencyKey,
    event.occurredAt.toISOString(),
    event.type,
    event.source,
    event.userId,
    event.accountId,
    event.entityType,
    event.entityId,
    event.territoryId,
    event.amountCents,
    JSON.stringify(event.payload),
  ]);
  if (rows.length > 0) return { eventId: rows[0].event_id, recorded: true };
  // The key was already there (this statement waited for the other writer to commit).
  const existing = await db.query<{ event_id: string }>("select event_id::text as event_id from event_keys where idempotency_key = $1", [
    event.idempotencyKey,
  ]);
  if (existing.rows.length === 0) throw new Error("The event was not recorded and its idempotency key was not found.");
  return { eventId: existing.rows[0].event_id, recorded: false };
}

const RECORD_SQL = `
with key as (
  insert into event_keys (idempotency_key, event_id, event_time)
  values ($1::text, gen_random_uuid(), $2::timestamptz)
  on conflict (idempotency_key) do nothing
  returning event_id
), event as (
  insert into events (id, idempotency_key, event_type, event_time, user_id, account_id, entity_type, entity_id,
                      territory_id, source, amount_cents, payload)
  select event_id, $1::text, $3::text, $2::timestamptz, $5::text, $6::text, $7::text, $8::text,
         $9::text, $4::text, $10::bigint, $11::jsonb
  from key
  returning id
)
insert into event_outbox (event_id, event_type, event_time, envelope)
select id, $3::text, $2::timestamptz,
       jsonb_build_object(
         'id', id::text, 'type', $3::text,
         'time', to_char($2::timestamptz at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
         'source', $4::text,
         'userId', $5::text, 'accountId', $6::text, 'entityType', $7::text, 'entityId', $8::text,
         'territoryId', $9::text, 'amountCents', $10::bigint, 'payload', $11::jsonb)
from event
returning event_id::text as event_id`;

const TYPE_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const SOURCE_PATTERN = /^[a-z][a-z0-9_]*$/;
const PAYLOAD_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;
const MAX_ID_LENGTH = 200;
const MAX_PAYLOAD_KEYS = 30;
const MAX_PAYLOAD_VALUE_LENGTH = 200;
const MAX_PAYLOAD_BYTES = 8 * 1024;
/** A clock a few minutes ahead on another server must not make an honest event "in the future". */
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
/** Looks like an email address, or a phone or account number: never in a payload. */
const PERSONAL_DATA = /@|\d{7,}/;
const NUL = "\u0000";
/** Seven digits or more before the decimal point: the same length the text check refuses. */
const LONG_NUMBER = 1_000_000;

type Validated = Required<Pick<EventInput, "idempotencyKey" | "type" | "source" | "occurredAt" | "payload">> & {
  userId: string | null;
  accountId: string | null;
  entityType: string | null;
  entityId: string | null;
  territoryId: string | null;
  amountCents: number | null;
};

function validate(input: EventInput, now: Date): Validated {
  function reject(message: string): never {
    throw new EventRejectedError(message);
  }
  const id = (value: string | undefined, name: string): string | null => {
    if (value === undefined) return null;
    if (typeof value !== "string" || !value.trim() || value.length > MAX_ID_LENGTH || value.includes(NUL)) {
      reject(`${name} must be 1 to ${MAX_ID_LENGTH} characters.`);
    }
    return value;
  };

  const idempotencyKey = input.idempotencyKey;
  if (typeof idempotencyKey !== "string" || !idempotencyKey.trim() || idempotencyKey.length > 255 || idempotencyKey.includes(NUL)) {
    reject("idempotencyKey must be 1 to 255 characters.");
  }
  if (typeof input.type !== "string" || input.type.length > 100 || !TYPE_PATTERN.test(input.type)) {
    reject("type must be lower-case and dot-separated, like lead.created.");
  }
  if (typeof input.source !== "string" || input.source.length > 50 || !SOURCE_PATTERN.test(input.source)) {
    reject("source must be a lower-case word, like web or stripe_webhook.");
  }
  const occurredAt = input.occurredAt ?? now;
  if (!(occurredAt instanceof Date) || Number.isNaN(occurredAt.getTime())) reject("occurredAt is not a date.");
  if (occurredAt.getTime() > now.getTime() + FUTURE_TOLERANCE_MS) reject("occurredAt is in the future.");

  const amountCents = input.amountCents ?? null;
  if (amountCents !== null && !Number.isSafeInteger(amountCents)) reject("amountCents must be a whole number of cents.");

  const payload = input.payload ?? {};
  const keys = Object.keys(payload);
  if (keys.length > MAX_PAYLOAD_KEYS) reject(`payload may have at most ${MAX_PAYLOAD_KEYS} keys.`);
  for (const key of keys) {
    // The name itself is never put in the message: a mistaken key can be the personal data.
    if (!PAYLOAD_KEY_PATTERN.test(key)) reject("a payload key is not a plain name (letters, digits and underscores).");
    const value = payload[key];
    if (value === null || typeof value === "boolean") continue;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) reject(`payload.${key} is not a finite number.`);
      // A phone or account number is just as personal as a number as it is as text. Money goes in amountCents.
      // Compared as a number, not as text: a very large one prints as "1e+21", which has no run of digits.
      if (Math.abs(value) >= LONG_NUMBER) reject(`payload.${key} looks like personal data (a long number). Amounts go in amountCents.`);
      continue;
    }
    if (typeof value !== "string") reject(`payload.${key} must be text, a number, true/false or null.`);
    // PostgreSQL cannot store this character in text or JSON: refuse it here, by name, not at the database.
    else if (value.includes(NUL)) reject(`payload.${key} contains a character that cannot be stored.`);
    else if (value.length > MAX_PAYLOAD_VALUE_LENGTH || PERSONAL_DATA.test(value)) {
      // The value itself is never put in the message: it may be the personal data.
      reject(`payload.${key} is too long or looks like personal data (an email address or a long number).`);
    }
  }
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_PAYLOAD_BYTES) reject("payload is larger than 8 KB.");

  return {
    idempotencyKey,
    type: input.type,
    source: input.source,
    occurredAt,
    payload,
    userId: id(input.userId, "userId"),
    accountId: id(input.accountId, "accountId"),
    entityType: id(input.entityType, "entityType"),
    entityId: id(input.entityId, "entityId"),
    territoryId: id(input.territoryId, "territoryId"),
    amountCents,
  };
}
