import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import Stripe from "stripe";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-db-stripe-webhook-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify({ demoRequests: [] }));

const WEBHOOK_SECRET = "whsec_test_secret";
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.STRIPE_PRICE_ID_PRO = "price_pro_test";

function signedRequest(event: Record<string, unknown>): Request {
  const payload = JSON.stringify(event);
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return new Request("https://app.ypnus.com/api/webhooks/stripe", {
    method: "POST",
    headers: { "Content-Type": "application/json", "stripe-signature": header },
    body: payload,
  });
}

function checkoutSessionEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_checkout_1",
    object: "event",
    type: "checkout.session.completed",
    created: 1_000,
    data: {
      object: {
        object: "checkout.session",
        customer: "cus_1",
        subscription: "sub_1",
        client_reference_id: "93720",
        payment_status: "paid",
        metadata: { ypnus_tier: "growth" },
        ...overrides,
      },
    },
  };
}

function subscriptionUpdatedEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_sub_1",
    object: "event",
    type: "customer.subscription.updated",
    created: 2_000,
    data: {
      object: {
        object: "subscription",
        id: "sub_1",
        customer: "cus_1",
        status: "active",
        metadata: { ypnus_tier: "pro" },
        items: { object: "list", data: [{ price: { id: "price_pro_test", product: "prod_pro" } }] },
        ...overrides,
      },
    },
  };
}

describe("Direct Stripe webhook — /api/webhooks/stripe route", async () => {
  const { POST } = await import("./route");
  const { findRevenueSubscriptionByStripeSubscriptionId } = await import("@/lib/db");
  const { mapStripeEventToFulfillmentPayload } = await import("@/lib/stripe-webhook");
  const { summarizeGetLive } = await import("@/lib/get-live");

  await it("rejects a request with a bad signature", async () => {
    const res = await POST(
      new Request("https://app.ypnus.com/api/webhooks/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "stripe-signature": "t=1,v1=deadbeef" },
        body: JSON.stringify(checkoutSessionEvent()),
      }),
    );
    assert.equal(res.status, 400);
  });

  await it("claims the ZIP and resolves tier from metadata on checkout.session.completed", async () => {
    const res = await POST(signedRequest(checkoutSessionEvent()));
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; applied: boolean; tier: string; zipClaimed: boolean };
    assert.equal(body.applied, true);
    assert.equal(body.tier, "growth");
    assert.equal(body.zipClaimed, true);

    const stored = findRevenueSubscriptionByStripeSubscriptionId("sub_1");
    assert.ok(stored);
    assert.deepEqual(stored?.claimedZips, ["93720"]);
  });

  await it("updates tier/status from customer.subscription.updated using subscription metadata", async () => {
    const res = await POST(signedRequest(subscriptionUpdatedEvent()));
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; applied: boolean; tier: string; status: string };
    assert.equal(body.applied, true);
    assert.equal(body.tier, "pro");
    assert.equal(body.status, "active");

    const stored = findRevenueSubscriptionByStripeSubscriptionId("sub_1");
    assert.equal(stored?.tier, "pro");
    // The earlier checkout event's claimed ZIP must survive an unrelated subscription update.
    assert.deepEqual(stored?.claimedZips, ["93720"]);
  });

  // A plan switched in Stripe's billing portal changes the PRICE; the subscription keeps the metadata
  // the original Payment Link gave it. The live prices carry their own `ypnus_tier` (a tier id).
  await it("follows the new price when a plan is switched, not the old plan's metadata, and keeps the ZIP code", async () => {
    const switched = {
      ...subscriptionUpdatedEvent({
        metadata: { ypnus_tier: "pro", pricing: "2026-11" }, // bought as Pro $99 (tier id "growth")
        items: { object: "list", data: [{ price: { id: "price_exclusive", product: "prod_ypn", metadata: { ypnus_tier: "elite" } } }] },
      }),
      id: "evt_switch_up",
      created: 2_100,
    };
    const res = await POST(signedRequest(switched));
    assert.equal(((await res.json()) as { tier: string }).tier, "elite");
    const stored = findRevenueSubscriptionByStripeSubscriptionId("sub_1");
    assert.equal(stored?.tier, "elite");
    assert.deepEqual(stored?.claimedZips, ["93720"]);
  });

  await it("a Founding Member Intro plan that moves to a higher price gets the higher plan and its price", async () => {
    const event = (id: string, created: number, tier: string, cents: number) => ({
      ...subscriptionUpdatedEvent({
        id: "sub_intro",
        metadata: { ypnus_plan: "pro_founding_intro", ypnus_tier: "growth" },
        items: { object: "list", data: [{ price: { id: `price_${tier}`, product: "prod_ypn", unit_amount: cents, recurring: { interval: "month", interval_count: 1 }, metadata: { ypnus_tier: tier } } }] },
      }),
      id,
      created,
    });
    await POST(signedRequest(event("evt_intro_1", 2_200, "growth", 9_900)));
    assert.equal(findRevenueSubscriptionByStripeSubscriptionId("sub_intro")?.monthlyPriceCents, 9_900);
    await POST(signedRequest(event("evt_intro_2", 2_300, "pro", 19_900)));
    const stored = findRevenueSubscriptionByStripeSubscriptionId("sub_intro");
    assert.equal(stored?.tier, "pro");
    assert.equal(stored?.monthlyPriceCents, 19_900);
    assert.equal(stored && summarizeGetLive(stored).nextCharge?.cents, 19_900, "the next charge still shows after the switch");
  });

  await it("an intro plan that moves to Pro yearly becomes Pro yearly, at a twelfth of the yearly price", async () => {
    const event = (id: string, created: number, price: Record<string, unknown>) => ({
      ...subscriptionUpdatedEvent({
        id: "sub_intro_year",
        metadata: { ypnus_plan: "pro_founding_intro", ypnus_tier: "growth" },
        items: { object: "list", data: [{ price: { product: "prod_ypn", metadata: { ypnus_tier: "growth" }, ...price } }] },
      }),
      id,
      created,
    });
    // The intro's $99 price is shared with the regular Pro links, so on its own it keeps the intro.
    const intro = event("evt_year_1", 2_310, { id: "price_1UDlUJBuaeDJIFLwJ2s4lsIf", unit_amount: 9_900, recurring: { interval: "month", interval_count: 1 } });
    assert.equal(mapStripeEventToFulfillmentPayload(intro as never)?.plan, "pro_founding_intro");
    await POST(signedRequest(intro));

    const yearly = event("evt_year_2", 2_320, { id: "price_1UdvS7BuaeDJIFLwAsfRMrYk", unit_amount: 99_000, recurring: { interval: "year", interval_count: 1 } });
    const payload = mapStripeEventToFulfillmentPayload(yearly as never);
    assert.equal(payload?.plan, "pro_yearly");
    assert.equal(payload?.priceMonthlyCents, 8_250);
    await POST(signedRequest(yearly));
    const stored = findRevenueSubscriptionByStripeSubscriptionId("sub_intro_year");
    assert.equal(stored?.tier, "growth");
    assert.equal(stored?.monthlyPriceCents, 8_250);
  });

  await it("a Pro yearly plan that moves to the $99 monthly price stops being recorded as yearly, and keeps its ZIP code", async () => {
    const event = (id: string, created: number, price: object) => ({
      ...subscriptionUpdatedEvent({
        id: "sub_1",
        metadata: { ypnus_plan: "pro_yearly", ypnus_tier: "growth" },
        items: { object: "list", data: [{ price: { product: "prod_ypn", metadata: { ypnus_tier: "growth" }, ...price } }] },
      }),
      id,
      created,
    });
    const yearly = event("evt_monthly_1", 2_150, { id: "price_1UdvS7BuaeDJIFLwAsfRMrYk", unit_amount: 99_000, recurring: { interval: "year", interval_count: 1 } });
    assert.equal(mapStripeEventToFulfillmentPayload(yearly as never)?.plan, "pro_yearly");
    await POST(signedRequest(yearly));
    assert.equal(findRevenueSubscriptionByStripeSubscriptionId("sub_1")?.monthlyPriceCents, 8_250);

    // The metadata still says yearly; the price itself bills monthly.
    const monthly = event("evt_monthly_2", 2_160, { id: "price_1UDlUJBuaeDJIFLwJ2s4lsIf", unit_amount: 9_900, recurring: { interval: "month", interval_count: 1 } });
    assert.equal(mapStripeEventToFulfillmentPayload(monthly as never)?.plan, undefined);
    await POST(signedRequest(monthly));
    const stored = findRevenueSubscriptionByStripeSubscriptionId("sub_1");
    assert.equal(stored?.tier, "growth");
    assert.equal(stored?.monthlyPriceCents, 9_900);
    assert.deepEqual(stored?.claimedZips, ["93720"]);
  });

  await it("a yearly plan with no tier in Stripe's metadata still keeps its Pro access when it moves to monthly", () => {
    const event = subscriptionUpdatedEvent({
      metadata: { ypnus_plan: "pro_yearly" },
      items: { object: "list", data: [{ price: { id: "price_other", product: "prod_ypn", unit_amount: 9_900, recurring: { interval: "month", interval_count: 1 } } }] },
    });
    const payload = mapStripeEventToFulfillmentPayload(event as never);
    assert.equal(payload?.plan, undefined);
    assert.equal(payload?.tier, "growth");
  });

  await it("an extra ZIP code add-on stays an add-on when its subscription updates", async () => {
    const addon = {
      ...subscriptionUpdatedEvent({
        id: "sub_addon",
        metadata: { ypnus_plan: "extra_zip_monthly" },
        items: { object: "list", data: [{ price: { id: "price_addon", product: "prod_zip", metadata: { ypnus_plan: "extra_zip_monthly" } } }] },
      }),
      id: "evt_addon",
      created: 2_400,
    };
    await POST(signedRequest(addon));
    assert.equal(findRevenueSubscriptionByStripeSubscriptionId("sub_addon")?.addon, "extra_zip");
  });

  await it("still acks 200 for an event type it doesn't act on", async () => {
    const res = await POST(
      signedRequest({ id: "evt_ignore", object: "event", type: "invoice.payment_succeeded", created: 3_000, data: { object: {} } }),
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { applied: boolean };
    assert.equal(body.applied, false);
  });

  await it("returns 500 (so Stripe retries) when applying the event hits an unexpected error", async () => {
    const res = await POST(
      signedRequest({ id: "evt_boom", object: "event", type: "checkout.session.completed", created: 4_000, data: { object: null } }),
    );
    assert.equal(res.status, 500);
  });

  after(() => {
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
});
