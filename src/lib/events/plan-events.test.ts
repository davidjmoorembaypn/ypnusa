import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-plan-events-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

/** The payment handler, end to end, with event recording switched on and off. */
describe("plan events from the payment handler", async () => {
  const { applyFulfillmentEvent, lockZipOnPaidInvoice } = await import("@/lib/fulfillment");
  const { readDb, writeDb } = await import("@/lib/db");
  const { replaceEventPipelineForTests } = await import("./pipeline");
  type Emitted = import("./pipeline").EmittedEvent;
  type Pipeline = import("./pipeline").EventPipeline;

  const emitted: Emitted[] = [];
  const recordingOn = () =>
    replaceEventPipelineForTests({ record: (event: Emitted) => void emitted.push(event), status: () => ({ recording: true }) } as unknown as Pipeline);
  /** The event is recorded in the background, after the payment has been answered. */
  const settled = () => new Promise((resolve) => setTimeout(resolve, 25));
  const types = () => emitted.map((event) => event.type);

  let clock = 1_800_000_000;
  const send = (eventType: string, sub: string, extra: Record<string, unknown> = {}) => {
    clock += 1;
    return applyFulfillmentEvent({
      stripeCustomerId: "cus_a",
      stripeSubscriptionId: sub,
      eventType,
      tier: "growth",
      customerEmail: "officer@example.com",
      eventCreatedAt: clock,
      eventId: `evt_${clock}`,
      ...extra,
    } as Parameters<typeof applyFulfillmentEvent>[0]);
  };
  const stored = (sub: string) => readDb().revenueSubscriptions.find((record) => record.stripeSubscriptionId === sub);

  afterEach(() => {
    emitted.length = 0;
    replaceEventPipelineForTests(null);
    writeDb((db) => {
      db.revenueSubscriptions.length = 0;
    });
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("a paid checkout is a start; the same plan paying again is not; cancelling it is a cancellation", async () => {
    recordingOn();
    const started = await send("checkout.session.completed", "sub_paid", { paymentStatus: "paid", zip: "93720" });
    assert.equal(started.ok && started.applied && started.status, "active");
    await settled();
    assert.deepEqual(types(), ["subscription.started"]);
    assert.equal(emitted[0].entityId, stored("sub_paid")?.id);
    assert.equal(emitted[0].territoryId, "93720");

    // A later event for the same active plan changes nothing about its status.
    await send("checkout.session.completed", "sub_paid", { paymentStatus: "paid", zip: "93720" });
    await settled();
    assert.deepEqual(types(), ["subscription.started"]);

    const cancelled = await send("customer.subscription.deleted", "sub_paid");
    assert.equal(cancelled.ok && cancelled.applied && cancelled.status, "cancelled");
    assert.equal(stored("sub_paid")?.status, "cancelled");
    await settled();
    assert.deepEqual(types(), ["subscription.started", "subscription.cancelled"]);
  });

  it("a plan paused for non-payment and paid again records the pause and the second start", async () => {
    recordingOn();
    await send("checkout.session.completed", "sub_paused", { paymentStatus: "paid", zip: "93720" });
    await send("customer.subscription.updated", "sub_paused", { subscriptionStatus: "unpaid" });
    await send("customer.subscription.updated", "sub_paused", { subscriptionStatus: "active" });
    await settled();
    assert.deepEqual(types(), ["subscription.started", "subscription.cancelled", "subscription.started"]);
    // One key per change, so the second start is not taken for a repeat of the first.
    assert.equal(new Set(emitted.map((event) => event.idempotencyKey)).size, 3);
    // An ordinary monthly plan has no price of its own: its events carry the tier's.
    assert.ok(emitted.every((event) => typeof event.amountCents === "number" && event.amountCents > 0));
  });

  it("a trial starts as a trial, and its first real payment is the start", async () => {
    recordingOn();
    await send("checkout.session.completed", "sub_trial", { paymentStatus: "no_payment_required", zip: "93720" });
    await settled();
    assert.deepEqual(types(), ["subscription.trial_started"]);

    // A $0 invoice changes nothing.
    await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_trial", amountPaidCents: 0, invoiceStatus: "paid" });
    await settled();
    assert.deepEqual(types(), ["subscription.trial_started"]);

    const lock = await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_trial", amountPaidCents: 9_999, invoiceStatus: "paid" });
    assert.equal(lock.applied, true);
    await settled();
    assert.deepEqual(types(), ["subscription.trial_started", "subscription.started"]);
    assert.equal(emitted[1].territoryId, "93720");
  });

  it("a trial that is cancelled before paying never counts as a cancellation", async () => {
    recordingOn();
    await send("checkout.session.completed", "sub_trial", { paymentStatus: "no_payment_required", zip: "93720" });
    await send("customer.subscription.deleted", "sub_trial");
    await settled();
    assert.deepEqual(types(), ["subscription.trial_started", "subscription.trial_cancelled"]);
  });

  it("with recording off the payment handler gives the same answers and records nothing", async () => {
    const started = await send("checkout.session.completed", "sub_off", { paymentStatus: "paid", zip: "93720" });
    assert.equal(started.ok && started.applied && started.status, "active");
    assert.deepEqual(stored("sub_off")?.claimedZips, ["93720"]);
    const cancelled = await send("customer.subscription.deleted", "sub_off");
    assert.equal(cancelled.ok && cancelled.applied && cancelled.status, "cancelled");
    // What matters is what was saved, not only what was answered.
    assert.equal(stored("sub_off")?.status, "cancelled");
    await settled();
    assert.deepEqual(emitted, []);
  });
});
