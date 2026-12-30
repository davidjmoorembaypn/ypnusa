import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import Stripe from "stripe";

/**
 * Refunds end to end through the webhook route. The invoice.paid and charge.refunded events have the
 * shape Stripe really sends on API version 2026-02-25.clover (checked against live events of Dec 2026):
 * invoice.paid names no payment and charge.refunded names no invoice or subscription.
 */
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-db-stripe-refund-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify({ demoRequests: [] }));
const WEBHOOK_SECRET = "whsec_test_secret";
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.RESEND_API_KEY = "re_test";

const T0 = 1_800_000_000;
const MONTH = 30 * 86_400;
const realFetch = globalThis.fetch;
let stripeStatus = 200;
let stripeCancels: string[] = [];
let emails: string[] = [];
let seq = 0;

describe("Stripe refunds cancel the plan", () => {
  let POST: (request: Request) => Promise<Response>;
  let plan: (id: string) => { status: string; claimedZips: string[] } | null;

  before(async () => {
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith("https://api.stripe.com/")) {
        stripeCancels.push(`${init?.method} ${url.split("/").pop()}`);
        return new Response("{}", { status: stripeStatus });
      }
      if (url.includes("resend.com")) {
        emails.push((JSON.parse(String(init?.body)) as { subject: string }).subject);
        return new Response(JSON.stringify({ id: "email" }), { status: 200, headers: { "content-type": "application/json" } });
      }
      throw new Error(`Unexpected request in a test: ${url}`);
    }) as typeof fetch;
    ({ POST } = await import("./route"));
    const { findRevenueSubscriptionByStripeSubscriptionId } = await import("@/lib/db");
    plan = (id) => findRevenueSubscriptionByStripeSubscriptionId(id);
  });
  beforeEach(() => {
    stripeStatus = 200;
    process.env.STRIPE_SECRET_KEY = "test_key";
  });
  after(() => {
    globalThis.fetch = realFetch;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  async function send(type: string, created: number, object: Record<string, unknown>, id = `evt_${++seq}`) {
    const payload = JSON.stringify({ id, object: "event", type, created, livemode: true, data: { object } });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    const response = await POST(new Request("https://ypnus.com/api/webhooks/stripe", { method: "POST", headers: { "stripe-signature": signature }, body: payload }));
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  }
  const invoicePaid = (sub: string, customer: string, at: number, amount = 9900, reason = "subscription_cycle") =>
    send("invoice.paid", at + 3, {
      id: `in_${sub}_${at}`, object: "invoice", status: "paid", customer, currency: "usd", amount_paid: amount, billing_reason: reason,
      parent: { type: "subscription_details", subscription_details: { subscription: sub } }, status_transitions: { paid_at: at },
    });
  async function buy(sub: string, customer: string, zip: string, at = T0, amount = 9900) {
    await send("checkout.session.completed", at + 2, {
      id: `cs_${sub}`, object: "checkout.session", mode: "subscription", customer, subscription: sub, client_reference_id: zip,
      payment_status: "paid", metadata: { ypnus_tier: "pro", pricing: "2026-11" }, customer_details: { email: `${customer}@example.com` },
    });
    await invoicePaid(sub, customer, at, amount, "subscription_create");
    assert.deepEqual(plan(sub)?.claimedZips, [zip]);
    stripeCancels = [];
    emails = [];
  }
  const refund = (customer: string, chargedAt: number, extra: Record<string, unknown> = {}, id?: string) =>
    send("charge.refunded", chargedAt + 86_400, {
      id: `ch_${customer}_${chargedAt}`, object: "charge", amount: 9900, amount_refunded: 9900, currency: "usd", customer,
      payment_intent: `pi_${customer}_${chargedAt}`, created: chargedAt, refunded: true, ...extra,
    }, id);

  it("a full refund of the first payment cancels the plan here and at Stripe, and opens the ZIP code", async () => {
    await buy("sub_a", "cus_a", "93720");
    const { body } = await refund("cus_a", T0);
    assert.deepEqual([body.applied, body.stripeCancelled, body.released], [true, true, ["93720"]]);
    assert.equal(plan("sub_a")?.status, "cancelled");
    assert.deepEqual(stripeCancels, ["DELETE sub_a"]);
    assert.deepEqual(emails, []);
    await buy("sub_a2", "cus_a2", "93720", T0 + 90_000);
  });

  it("a full refund of a later month's payment cancels it too", async () => {
    await buy("sub_b", "cus_b", "93721");
    await invoicePaid("sub_b", "cus_b", T0 + MONTH);
    await invoicePaid("sub_b", "cus_b", T0 + 2 * MONTH);
    await refund("cus_b", T0 + MONTH);
    assert.equal(plan("sub_b")?.status, "cancelled");
    assert.deepEqual(stripeCancels, ["DELETE sub_b"]);
  });

  it("a partial refund changes nothing; refunding the rest later cancels", async () => {
    await buy("sub_c", "cus_c", "93722");
    await refund("cus_c", T0, { refunded: false, amount_refunded: 4000 });
    assert.equal(plan("sub_c")?.status, "active");
    assert.deepEqual(stripeCancels, []);
    await refund("cus_c", T0);
    assert.equal(plan("sub_c")?.status, "cancelled");
  });

  it("the same refund delivered twice cancels once here", async () => {
    await buy("sub_d", "cus_d", "93723");
    await refund("cus_d", T0, {}, "evt_same");
    const again = await refund("cus_d", T0, {}, "evt_same");
    assert.deepEqual([again.status, again.body.applied, again.body.stripeCancelled], [200, false, true]);
    assert.equal(plan("sub_d")?.status, "cancelled");
    assert.deepEqual(emails, []);
  });

  it("without the Stripe key the plan still ends here and the owner is emailed once", async () => {
    await buy("sub_e", "cus_e", "93725");
    delete process.env.STRIPE_SECRET_KEY;
    const { status, body } = await refund("cus_e", T0, {}, "evt_nokey");
    await refund("cus_e", T0, {}, "evt_nokey");
    assert.deepEqual([status, body.applied, body.stripeCancelled], [200, true, false]);
    assert.deepEqual(emails, ["Action needed: cancel a refunded plan in Stripe"]);
  });

  it("when Stripe is busy the event is retried and the retry cancels", async () => {
    await buy("sub_f", "cus_f", "93726");
    stripeStatus = 503;
    assert.equal((await refund("cus_f", T0, {}, "evt_busy")).status, 500);
    stripeStatus = 200;
    const retry = await refund("cus_f", T0, {}, "evt_busy");
    assert.deepEqual([retry.status, retry.body.stripeCancelled], [200, true]);
    assert.deepEqual(stripeCancels, ["DELETE sub_f", "DELETE sub_f"]);
  });

  it("with two plans, only the refunded one is cancelled", async () => {
    await buy("sub_g1", "cus_g", "93727");
    await buy("sub_g2", "cus_g", "93728", T0 + 5 * 86_400);
    await refund("cus_g", T0 + 5 * 86_400);
    assert.deepEqual([plan("sub_g1")?.status, plan("sub_g2")?.status], ["active", "cancelled"]);
    assert.deepEqual(stripeCancels, ["DELETE sub_g2"]);
  });

  it("never guesses: a refund that fits no single plan cancels nothing and emails the owner", async () => {
    await buy("sub_h", "cus_h", "93730");
    await refund("cus_h", T0 + 7 * 86_400, { amount: 2500, amount_refunded: 2500 });
    // The difference charged for a plan change is not the plan itself.
    await invoicePaid("sub_h", "cus_h", T0 + 9 * 86_400, 10_000, "subscription_update");
    await refund("cus_h", T0 + 9 * 86_400, { amount: 10_000, amount_refunded: 10_000 });
    assert.equal(plan("sub_h")?.status, "active");
    assert.deepEqual(stripeCancels, []);
    assert.deepEqual(emails, Array(2).fill("Action needed: check a refund in Stripe"));
  });

  it("ignores refunds for customers of the owner's other businesses in the same Stripe account", async () => {
    emails = [];
    stripeCancels = [];
    const { status, body } = await refund("cus_elsewhere", T0);
    assert.deepEqual([status, body.applied, emails, stripeCancels], [200, false, [], []]);
  });

  it("refunding a 5-year prepaid plan leaves the same customer's monthly plan alone", async () => {
    await buy("sub_i", "cus_i", "93612");
    const at = T0 + 3 * 86_400;
    await send("checkout.session.completed", at, {
      id: "cs_prepaid", object: "checkout.session", mode: "payment", customer: "cus_i", payment_intent: `pi_cus_i_${at}`, subscription: null,
      client_reference_id: "93611", payment_status: "paid", metadata: { ypnus_tier: "pro", ypnus_term: "5y", pricing: "2026-11" },
    });
    emails = [];
    await refund("cus_i", at, { amount: 399_900, amount_refunded: 399_900 });
    assert.deepEqual([plan(`prepaid_pi_cus_i_${at}`)?.status, plan("sub_i")?.status], ["cancelled", "active"]);
    assert.deepEqual([emails, stripeCancels], [[], []]);
  });
});
