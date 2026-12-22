import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-zip-lock-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("ZIP code locks only on the first real payment", async () => {
  const { applyFulfillmentEvent, lockZipOnPaidInvoice } = await import("./fulfillment");
  const { readDb, writeDb } = await import("./db");

  let clock = 1_800_000_000;
  function checkout(sub: string, customer: string, paymentStatus: "paid" | "no_payment_required", zip = "93720") {
    clock += 1;
    return applyFulfillmentEvent({
      stripeCustomerId: customer,
      stripeSubscriptionId: sub,
      zip,
      eventType: "checkout.session.completed",
      paymentStatus,
      tier: "growth",
      customerEmail: `${customer}@example.com`,
      eventCreatedAt: clock,
      eventId: `evt_${clock}`,
    });
  }
  const record = (sub: string) => readDb().revenueSubscriptions.find((s) => s.stripeSubscriptionId === sub)!;

  afterEach(() =>
    writeDb((db) => {
      db.revenueSubscriptions.length = 0;
    }),
  );
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("a trial checkout leaves the ZIP code open and remembers it as pending", async () => {
    const result = await checkout("sub_trial", "cus_a", "no_payment_required");
    assert.equal(result.ok && result.applied && result.zipClaimed, false);
    assert.deepEqual(record("sub_trial").claimedZips, []);
    assert.equal(record("sub_trial").pendingZip, "93720");
    assert.equal(record("sub_trial").status, "trialing");
  });

  it("a $0 invoice does not lock; the first paid invoice does", async () => {
    await checkout("sub_trial", "cus_a", "no_payment_required");
    assert.equal((await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_trial", amountPaidCents: 0, invoiceStatus: "paid" })).applied, false);
    const lock = await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_trial", amountPaidCents: 9999, invoiceStatus: "paid" });
    assert.equal(lock.zipClaimed, true);
    assert.deepEqual(record("sub_trial").claimedZips, ["93720"]);
    assert.equal(record("sub_trial").pendingZip, undefined);
    assert.equal(record("sub_trial").status, "active");
    // Redelivery is a no-op.
    assert.equal((await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_trial", amountPaidCents: 9999, invoiceStatus: "paid" })).applied, false);
  });

  it("pay-now checkout locks immediately", async () => {
    await checkout("sub_now", "cus_b", "paid");
    assert.deepEqual(record("sub_now").claimedZips, ["93720"]);
    assert.equal(record("sub_now").status, "active");
  });

  it("whoever pays first gets the ZIP code; the trialist is flagged", async () => {
    await checkout("sub_trial", "cus_a", "no_payment_required");
    await checkout("sub_now", "cus_b", "paid");
    const lock = await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_trial", amountPaidCents: 9999, invoiceStatus: "paid" });
    assert.equal(lock.zipConflict, true);
    assert.deepEqual(record("sub_trial").claimedZips, []);
    assert.equal(record("sub_trial").zipLockConflict?.zip, "93720");
    assert.deepEqual(record("sub_now").claimedZips, ["93720"]);
  });

  it("a 5-year prepaid purchase locks now, expires in 5 years, and a full refund releases it", async () => {
    const { mapStripeEventToFulfillmentPayload } = await import("./stripe-webhook");
    const { isLiveSubscription } = await import("./subscription-live");
    const created = 1_800_100_000;
    const checkoutEvent = {
      id: "evt_prepaid",
      created,
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "payment",
          customer: "cus_p",
          payment_intent: "pi_123",
          subscription: null,
          client_reference_id: "93612",
          payment_status: "paid",
          metadata: { ypnus_tier: "pro", ypnus_term: "5y", pricing: "2026-11" },
          customer_details: { email: "prepaid@example.com" },
        },
      },
    } as never;
    const payload = mapStripeEventToFulfillmentPayload(checkoutEvent)!;
    const applied = await applyFulfillmentEvent(payload);
    assert.equal(applied.ok && applied.applied && applied.zipClaimed, true);
    const rec = record("prepaid_pi_123");
    assert.equal(rec.tier, "growth"); // public "Pro" = tier id growth
    assert.deepEqual(rec.claimedZips, ["93612"]);
    assert.equal(new Date(rec.expiresAt!).getUTCFullYear(), new Date(created * 1000).getUTCFullYear() + 5);
    assert.equal(isLiveSubscription(rec, created * 1000 + 1000), true);
    assert.equal(isLiveSubscription(rec, Date.parse(rec.expiresAt!) + 1), false);

    const refund = mapStripeEventToFulfillmentPayload({
      id: "evt_refund",
      created: created + 100,
      type: "charge.refunded",
      data: { object: { refunded: true, payment_intent: "pi_123", customer: "cus_p" } },
    } as never)!;
    await applyFulfillmentEvent(refund);
    assert.equal(record("prepaid_pi_123").status, "cancelled");
  });
  describe("a full refund of a monthly plan's first payment", () => {
    async function paidTrial(sub = "sub_m", customer = "cus_m", ref = "pi_first") {
      await checkout(sub, customer, "no_payment_required");
      await lockZipOnPaidInvoice({ stripeSubscriptionId: sub, amountPaidCents: 9900, invoiceStatus: "paid", paymentRef: ref, billingReason: "subscription_cycle" });
    }
    const refundOf = (ref: string, extra: { fullyRefunded?: boolean; eventId?: string } = {}) => {
      clock += 1;
      return import("./fulfillment").then((m) =>
        m.releaseOnFirstPaymentRefund({
          paymentIntentId: ref,
          chargeId: "ch_x",
          fullyRefunded: extra.fullyRefunded ?? true,
          eventId: extra.eventId ?? `evt_refund_${clock}`,
          eventCreatedAt: clock,
        }),
      );
    };

    it("remembers the first paid invoice's payment and ignores later renewals", async () => {
      await paidTrial();
      assert.equal(record("sub_m").stripePaymentIntentId, "pi_first");
      await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_m", amountPaidCents: 9900, invoiceStatus: "paid", paymentRef: "pi_renewal", billingReason: "subscription_cycle" });
      assert.equal(record("sub_m").stripePaymentIntentId, "pi_first");
    });

    it("(a) cancels the plan and releases the ZIP code", async () => {
      const { isLiveSubscription } = await import("./subscription-live");
      await paidTrial();
      assert.equal(isLiveSubscription(record("sub_m")), true);
      const result = await refundOf("pi_first");
      assert.equal(result.applied && result.stripeSubscriptionId, "sub_m");
      assert.equal(record("sub_m").status, "cancelled");
      assert.equal(isLiveSubscription(record("sub_m")), false);
      // The released ZIP code can be locked by someone else.
      await checkout("sub_next", "cus_n", "paid");
      assert.equal(record("sub_next").status, "active");
      assert.deepEqual(record("sub_next").claimedZips, ["93720"]);
    });

    it("also matches by the charge id", async () => {
      await paidTrial("sub_c", "cus_c", "ch_first");
      const result = await import("./fulfillment").then((m) =>
        m.releaseOnFirstPaymentRefund({ chargeId: "ch_first", fullyRefunded: true, eventId: "evt_c", eventCreatedAt: clock + 10 }),
      );
      assert.equal(result.applied, true);
      assert.equal(record("sub_c").status, "cancelled");
    });

    it("(b) a partial refund keeps the plan and the ZIP code", async () => {
      await paidTrial();
      const result = await refundOf("pi_first", { fullyRefunded: false });
      assert.equal(result.applied, false);
      assert.equal(record("sub_m").status, "active");
      assert.deepEqual(record("sub_m").claimedZips, ["93720"]);
    });

    it("a refund of some other payment changes nothing", async () => {
      await paidTrial();
      assert.equal((await refundOf("pi_renewal")).applied, false);
      assert.equal(record("sub_m").status, "active");
    });

    it("(c) the same refund delivered twice cancels once and the replay is a no-op", async () => {
      await paidTrial();
      const first = await refundOf("pi_first", { eventId: "evt_same" });
      const again = await refundOf("pi_first", { eventId: "evt_same" });
      const differentEvent = await refundOf("pi_first", { eventId: "evt_other" });
      assert.equal(first.applied, true);
      assert.equal(again.applied, false);
      assert.equal(differentEvent.applied, false);
      assert.equal(record("sub_m").status, "cancelled");
    });
  });

  describe("billing edge cases (audit H1, H3)", () => {
    function subEvent(sub: string, customer: string, subscriptionStatus: string, createdAt: number, eventType = "customer.subscription.updated") {
      return applyFulfillmentEvent({
        stripeCustomerId: customer,
        stripeSubscriptionId: sub,
        eventType,
        subscriptionStatus,
        tier: "growth",
        eventCreatedAt: createdAt,
        eventId: `evt_sub_${createdAt}`,
      });
    }
    function checkoutAt(sub: string, customer: string, paymentStatus: "paid" | "no_payment_required", createdAt: number, zip = "93720") {
      return applyFulfillmentEvent({
        stripeCustomerId: customer,
        stripeSubscriptionId: sub,
        zip,
        eventType: "checkout.session.completed",
        paymentStatus,
        tier: "growth",
        customerEmail: `${customer}@example.com`,
        eventCreatedAt: createdAt,
        eventId: `evt_co_${createdAt}`,
      });
    }
    const find = (sub: string) => readDb().revenueSubscriptions.find((s) => s.stripeSubscriptionId === sub);

    it("an incomplete subscription (first payment not through) creates no plan and grants nothing", async () => {
      const result = await subEvent("sub_inc", "cus_inc", "incomplete", 1_900_000_000, "customer.subscription.created");
      assert.equal(result.ok && result.applied, false);
      assert.equal(find("sub_inc"), undefined);
      // Once the payment clears, the update to active provisions the plan.
      await subEvent("sub_inc", "cus_inc", "active", 1_900_000_010);
      assert.equal(find("sub_inc")?.status, "active");
    });

    it("an incomplete event never downgrades or releases a plan that is already paid", async () => {
      await checkoutAt("sub_paid", "cus_p", "paid", 1_900_000_100);
      assert.deepEqual(find("sub_paid")?.claimedZips, ["93720"]);
      // Same second as the checkout, delivered after it.
      const result = await subEvent("sub_paid", "cus_p", "incomplete", 1_900_000_100, "customer.subscription.created");
      assert.equal(result.ok && result.applied, false);
      assert.equal(find("sub_paid")?.status, "active");
      assert.deepEqual(find("sub_paid")?.claimedZips, ["93720"]);
    });

    it("a paid checkout that arrives after a newer event still locks its ZIP code and records the buyer", async () => {
      await subEvent("sub_late", "cus_l", "active", 1_900_000_210, "customer.subscription.created");
      assert.deepEqual(find("sub_late")?.claimedZips, []);
      const result = await checkoutAt("sub_late", "cus_l", "paid", 1_900_000_200);
      assert.equal(result.ok && result.applied && result.zipClaimed, true);
      const saved = find("sub_late")!;
      assert.deepEqual(saved.claimedZips, ["93720"]);
      assert.equal(saved.ownerEmail, "cus_l@example.com");
      assert.equal(saved.status, "active");
      // The newer event stays the last one applied.
      assert.equal(saved.lastStripeEventCreatedAt, 1_900_000_210);
    });

    it("a late trial checkout only remembers the ZIP code; the first paid invoice locks it", async () => {
      await subEvent("sub_lt", "cus_t", "trialing", 1_900_000_310, "customer.subscription.created");
      await checkoutAt("sub_lt", "cus_t", "no_payment_required", 1_900_000_300);
      assert.deepEqual(find("sub_lt")?.claimedZips, []);
      assert.equal(find("sub_lt")?.pendingZip, "93720");
      assert.equal(find("sub_lt")?.status, "trialing");
      const lock = await lockZipOnPaidInvoice({ stripeSubscriptionId: "sub_lt", amountPaidCents: 19900, invoiceStatus: "paid" });
      assert.equal(lock.zipClaimed, true);
      assert.deepEqual(find("sub_lt")?.claimedZips, ["93720"]);
    });

    it("a late checkout for a cancelled plan adds nothing and locks nothing", async () => {
      await subEvent("sub_gone", "cus_g", "active", 1_900_000_400, "customer.subscription.created");
      await applyFulfillmentEvent({ stripeCustomerId: "cus_g", stripeSubscriptionId: "sub_gone", eventType: "customer.subscription.deleted", eventCreatedAt: 1_900_000_420, eventId: "evt_del_gone" });
      const result = await checkoutAt("sub_gone", "cus_g", "paid", 1_900_000_405);
      assert.equal(result.ok && result.applied, false);
      assert.deepEqual(find("sub_gone")?.claimedZips, []);
      assert.equal(find("sub_gone")?.status, "cancelled");
    });

    it("a late checkout never replaces a ZIP code the plan already holds", async () => {
      await checkoutAt("sub_has", "cus_h", "paid", 1_900_000_510, "93721");
      const result = await checkoutAt("sub_has", "cus_h", "paid", 1_900_000_500, "93720");
      assert.equal(result.ok && result.applied && result.zipClaimed, false);
      assert.deepEqual(find("sub_has")?.claimedZips, ["93721"]);
    });

    it("other events that arrive out of order are still skipped", async () => {
      await subEvent("sub_ord", "cus_o", "active", 1_900_000_610, "customer.subscription.created");
      const older = await subEvent("sub_ord", "cus_o", "canceled", 1_900_000_600);
      assert.equal(older.ok && older.applied, false);
      assert.equal(find("sub_ord")?.status, "active");
    });
  });
});
