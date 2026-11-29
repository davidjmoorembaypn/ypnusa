/**
 * The event pipeline's shared types. See docs/EVENT_PIPELINE.md.
 *
 * Privacy rule (the same one as src/lib/funnel-events.ts): an event describes what happened and
 * to which record, by id. Borrower personal data (names, emails, phone numbers, addresses, free
 * text) must never be put in an event, because events leave the database: they are published to
 * the event bus and archived. `recordEvent` refuses a payload that looks like it carries any.
 */

/** The event types the daily rollups count. Other types are stored and published, not counted. */
export const COUNTED_EVENTS = {
  userLogin: "user.login",
  leadCreated: "lead.created",
  leadContacted: "lead.contacted",
  appointmentBooked: "lead.appointment.booked",
  applicationCompleted: "loan.application.completed",
  loanFunded: "loan.funded",
  cerebroPrompt: "cerebro.prompt",
  territoryViewed: "territory.viewed",
  subscriptionStarted: "subscription.started",
  subscriptionCancelled: "subscription.cancelled",
} as const;

export interface EventInput {
  /**
   * The same value for every attempt to record the same thing (for example
   * `stripe:<event id>` or `lead-created:<lead id>`). A second attempt records nothing.
   *
   * A key is remembered for as long as its event is kept. With a keep period set
   * (YPN_EVENT_RETENTION_MONTHS), the key is removed with the event, and a retry that arrives
   * later than that is recorded as new. With no keep period, keys are kept for good.
   */
  idempotencyKey: string;
  /** Lower-case, dot-separated: `lead.created`, `loan.funded`. */
  type: string;
  /** Where the event came from inside the app: `web`, `stripe_webhook`, `cerebro`. */
  source: string;
  /** When it happened. Defaults to now. May not be in the future. */
  occurredAt?: Date;
  userId?: string;
  accountId?: string;
  entityType?: string;
  entityId?: string;
  /** The ZIP code, when the event belongs to one. */
  territoryId?: string;
  /** A money amount in cents: the loan amount on `loan.funded`, the monthly price on `subscription.*`. */
  amountCents?: number;
  /** Small, flat facts about the event. No borrower personal data. */
  payload?: Record<string, string | number | boolean | null>;
}

export interface RecordedEvent {
  eventId: string;
  /** False when this idempotency key was already recorded: nothing was written. */
  recorded: boolean;
}

/** What is published for one event (the `Detail` of the EventBridge entry). */
export interface EventEnvelope {
  id: string;
  type: string;
  time: string;
  source: string;
  userId: string | null;
  accountId: string | null;
  entityType: string | null;
  entityId: string | null;
  territoryId: string | null;
  amountCents: number | null;
  payload: Record<string, string | number | boolean | null>;
}

/** One claimed outbox row, on its way to the publisher. */
export interface OutboxMessage {
  /** The outbox row id (a bigint, carried as text). */
  id: string;
  eventId: string;
  eventType: string;
  eventTime: string;
  envelope: EventEnvelope;
  /** How many times this row has been claimed, this one included. */
  attemptCount: number;
}

export interface PublishOutcome {
  id: string;
  ok: boolean;
  /** A short error code or name. Never a payload. */
  error?: string;
}

export interface EventPublisher {
  /** Publishes every message and answers for each one. Must not throw for a per-message failure. */
  publish(messages: OutboxMessage[]): Promise<PublishOutcome[]>;
}

/** Thrown when an event is refused before anything is written. The caller has a bug to fix. */
export class EventRejectedError extends Error {
  readonly code = "EVENT_REJECTED";
  constructor(message: string) {
    super(message);
    this.name = "EventRejectedError";
  }
}
