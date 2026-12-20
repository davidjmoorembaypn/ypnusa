import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-stripe-plans-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("Pro yearly and the extra ZIP code add-on", async () => {
  const { applyFulfillmentEvent } = await import("./fulfillment");
  const { entitlementForEmail, claimedZipsForEmail } = await import("./accounts");
  const { readDb, writeDb } = await import("./db");
  const { STRIPE_PLANS, stripePlanFrom, stripePlanCheckoutUrl } = await import("./stripe-plans");
  const { mapStripeEventToFulfillmentPayload } = await import("./stripe-webhook");

  let clock = 2_000_000_000;
  function checkout(sub: string, customer: string, email: string, zip: string, extra: Record<string, unknown>) {
    clock += 1;
    return applyFulfillmentEvent({
      stripeCustomerId: customer,
      stripeSubscriptionId: sub,
      zip,
      eventType: "checkout.session.completed",
      paymentStatus: "paid",
      customerEmail: email,
      eventCreatedAt: clock,
      eventId: `evt_${clock}`,
      ...extra,
    });
  }
  const record = (sub: string) => readDb().revenueSubscriptions.find((s) => s.stripeSubscriptionId === sub)!;

  afterEach(() =>
    writeDb((db) => {
      db.revenueSubscriptions.length = 0;
    }),
  );
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("prices match what David approved", async () => {
    assert.equal(STRIPE_PLANS.pro_yearly.priceCents, 99000);
    assert.equal(STRIPE_PLANS.extra_zip_monthly.priceCents, 7900);
    assert.equal(STRIPE_PLANS.extra_zip_yearly.priceCents, 79000);
  });

  it("the Founding Member Intro is $19 for 30 days, then the $99 monthly Pro price", async () => {
    const plan = STRIPE_PLANS.pro_founding_intro;
    assert.equal(plan.priceCents, 9900);
    assert.equal(plan.monthlyPriceCents, 9900);
    assert.deepEqual(plan.intro, { priceCents: 1900, days: 30 });
  });

  it("the intro link carries the promo code and the ZIP code, and is recognised by its Payment Link id only", async () => {
    const url = new URL(stripePlanCheckoutUrl("pro_founding_intro", "93291") ?? "");
    assert.equal(url.hostname, "buy.stripe.com");
    assert.equal(url.searchParams.get("prefilled_promo_code"), "FOUNDING19");
    assert.equal(url.searchParams.get("client_reference_id"), "93291");
    assert.equal(new URL(stripePlanCheckoutUrl("pro_founding_intro") ?? "").searchParams.get("prefilled_promo_code"), "FOUNDING19");
    // The regular $99 price is shared with other links, so a price id alone must not mean "intro".
    assert.equal(stripePlanFrom({ paymentLinkId: "plink_1UooUlBuaeDJIFLw8d8unurZ" }), "pro_founding_intro");
    assert.equal(stripePlanFrom({ priceId: "price_1UDlUJBuaeDJIFLwJ2s4lsIf" }), undefined);
    // Other plans' links are unchanged: no promo code added.
    assert.equal(new URL(stripePlanCheckoutUrl("pro_yearly", "93291") ?? "").searchParams.has("prefilled_promo_code"), false);
  });

  it("recognises a plan from metadata only when it's a known key", async () => {
    assert.equal(stripePlanFrom({ metadataPlan: " Pro_Yearly " }), "pro_yearly");
    assert.equal(stripePlanFrom({ metadataPlan: "free_forever" }), undefined);
    assert.equal(stripePlanFrom({ metadataPlan: "__proto__" }), undefined);
    assert.equal(stripePlanFrom({}), undefined);
  });

  it("recognises the live Payment Links and prices without metadata", async () => {
    assert.equal(stripePlanFrom({ paymentLinkId: "plink_1UdvSbBuaeDJIFLw5iau4wWt" }), "pro_yearly");
    assert.equal(stripePlanFrom({ priceId: "price_1UdvSNBuaeDJIFLwZbYJRkMf" }), "extra_zip_monthly");
    assert.equal(stripePlanFrom({ priceId: "price_1UdvSOBuaeDJIFLwbMqTrrlh" }), "extra_zip_yearly");
    assert.equal(stripePlanFrom({ paymentLinkId: "plink_somethingelse" }), undefined);
  });

  it("the webhook passes ypnus_plan through from a checkout and a subscription", async () => {
    const session = mapStripeEventToFulfillmentPayload({
      id: "evt_1",
      created: 1,
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "subscription",
          subscription: "sub_1",
          customer: "cus_1",
          payment_status: "paid",
          client_reference_id: "93291",
          metadata: { ypnus_plan: "extra_zip_yearly" },
          payment_link: "plink_unknown",
          customer_details: { email: "a@example.com" },
        },
      },
    } as never);
    assert.equal(session?.plan, "extra_zip_yearly");
    const sub = mapStripeEventToFulfillmentPayload({
      id: "evt_2",
      created: 2,
      type: "customer.subscription.created",
      data: { object: { customer: "cus_1", id: "sub_1", status: "active", metadata: { ypnus_plan: "pro_yearly" }, items: { data: [] } } },
    } as never);
    assert.equal(sub?.plan, "pro_yearly");
  });

  it("Pro yearly grants Pro and locks the ZIP code at checkout", async () => {
    const result = await checkout("sub_year", "cus_year", "year@example.com", "93291", { plan: "pro_yearly" });
    assert.equal(result.ok && result.applied && result.tier, "growth");
    assert.deepEqual(record("sub_year").claimedZips, ["93291"]);
    assert.equal(record("sub_year").monthlyPriceCents, 8250);
    assert.equal(record("sub_year").addon, undefined);
    assert.equal(entitlementForEmail("year@example.com").tier, "growth");
  });

  it("the Founding Member Intro grants Pro, locks the ZIP code at checkout and records $99 a month", async () => {
    const result = await checkout("sub_intro", "cus_intro", "intro@example.com", "93291", { plan: "pro_founding_intro" });
    assert.equal(result.ok && result.applied && result.tier, "growth");
    assert.deepEqual(record("sub_intro").claimedZips, ["93291"]);
    assert.equal(record("sub_intro").monthlyPriceCents, 9900);
    assert.equal(record("sub_intro").addon, undefined);
    assert.equal(entitlementForEmail("intro@example.com").tier, "growth");
  });

  it("an extra ZIP code holds its ZIP code but never grants a plan, and never lowers one", async () => {
    await checkout("sub_base", "cus_base", "lo@example.com", "93291", { tier: "elite" });
    const addon = await checkout("sub_add", "cus_add", "lo@example.com", "93292", { plan: "extra_zip_monthly" });
    assert.equal(addon.ok && addon.applied && addon.tier, undefined);
    assert.equal(record("sub_add").addon, "extra_zip");
    assert.deepEqual(record("sub_add").claimedZips, ["93292"]);
    assert.deepEqual(claimedZipsForEmail("lo@example.com").sort(), ["93291", "93292"]);
    assert.equal(entitlementForEmail("lo@example.com").tier, "elite");

    // Bought alone, it gives no plan access.
    await checkout("sub_alone", "cus_alone", "alone@example.com", "93611", { plan: "extra_zip_yearly" });
    assert.deepEqual(record("sub_alone").claimedZips, ["93611"]);
    assert.deepEqual(entitlementForEmail("alone@example.com"), { tier: "free", subscriptionStatus: "none" });
  });

  it("an add-on for a ZIP code someone else holds is flagged like any other paid checkout", async () => {
    await checkout("sub_a", "cus_a", "a@example.com", "93277", { tier: "growth" });
    await checkout("sub_b", "cus_b", "b@example.com", "93277", { plan: "extra_zip_monthly" });
    assert.deepEqual(record("sub_b").claimedZips, []);
    assert.equal(record("sub_b").zipLockConflict?.zip, "93277");
  });
});
