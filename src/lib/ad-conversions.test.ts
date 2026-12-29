import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import Stripe from "stripe";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-ad-conversions-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify({ demoRequests: [] }));
const WEBHOOK_SECRET = "whsec_test_secret";
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
delete process.env.STRIPE_SECRET_KEY;

const DAY = 86_400_000;
let eventNumber = 0;

function setIds(on: boolean) {
  process.env.NEXT_PUBLIC_GOOGLE_ADS_ID = on ? "AW-123456789" : "";
  process.env.NEXT_PUBLIC_GADS_SIGNUP_LABEL = on ? "SignupLabel" : "";
  process.env.NEXT_PUBLIC_GADS_PURCHASE_LABEL = on ? "PurchaseLabel" : "";
}

function session(id: string, overrides: Record<string, unknown> = {}): Stripe.Checkout.Session {
  return {
    object: "checkout.session",
    id: `cs_test_${id}0000000000`,
    status: "complete",
    mode: "subscription",
    created: Math.floor(Date.now() / 1000),
    customer: `cus_${id}`,
    subscription: `sub_${id}`,
    client_reference_id: null,
    payment_status: "paid",
    amount_total: 9900,
    currency: "usd",
    customer_details: { email: `${id}@example.com` },
    metadata: { ypnus_tier: "pro", pricing: "2026-11" },
    ...overrides,
  } as unknown as Stripe.Checkout.Session;
}

async function webhook(type: string, object: unknown) {
  const { POST } = await import("@/app/api/webhooks/stripe/route");
  eventNumber += 1;
  const payload = JSON.stringify({ id: `evt_ads_${eventNumber}`, object: "event", type, livemode: true, created: Math.floor(Date.now() / 1000) + eventNumber, data: { object } });
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  const response = await POST(new Request("https://ypnus.com/api/webhooks/stripe", { method: "POST", headers: { "stripe-signature": signature }, body: payload }));
  assert.equal(response.status, 200);
}

async function records() {
  const { readDb } = await import("@/lib/db");
  return readDb().adConversions;
}

before(() => setIds(true));
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

describe("Google Ads conversions on the server", () => {
  it("records a paid checkout at the amount paid, with its click, and still locks the ZIP code", async () => {
    const { checkoutConversionFor, markConversionSent } = await import("./ad-conversions");
    const { readDb } = await import("@/lib/db");
    const paid = session("paid", { client_reference_id: "93720_gclid_test_gclid_123" });
    await webhook("checkout.session.completed", paid);
    assert.deepEqual(readDb().revenueSubscriptions.find((s) => s.stripeSubscriptionId === "sub_paid")?.claimedZips, ["93720"]);
    const answer = await checkoutConversionFor(paid.id);
    assert.deepEqual(answer, {
      status: "ready",
      conversion: {
        kind: "purchase",
        transactionId: paid.id,
        value: 99,
        currency: "USD",
        emailSha256: createHash("sha256").update("paid@example.com").digest("hex"),
      },
    });
    assert.deepEqual((await records()).find((r) => r.id === paid.id)?.click, { gclid: "test_gclid_123" });

    markConversionSent({ sessionId: paid.id });
    assert.deepEqual(await checkoutConversionFor(paid.id), { status: "none" });
    await webhook("checkout.session.completed", paid);
    assert.equal((await records()).filter((r) => r.checkoutSessionId === paid.id).length, 1);
  });

  it("locks no ZIP code when the click came without one", async () => {
    const { readDb } = await import("@/lib/db");
    await webhook("checkout.session.completed", session("nozip", { client_reference_id: "00000_gclid_93612abc93612" }));
    assert.deepEqual(readDb().revenueSubscriptions.find((s) => s.stripeSubscriptionId === "sub_nozip")?.claimedZips, []);
  });

  it("counts a $0 trial as one $15 sign-up, and its first charge separately", async () => {
    const { checkoutConversionFor } = await import("./ad-conversions");
    const { findAccountByEmail } = await import("@/lib/accounts");
    const trial = session("trial", { client_reference_id: "93230_gbraid_0AAAAAtest", payment_status: "no_payment_required", amount_total: 0 });
    await webhook("checkout.session.completed", trial);
    const account = findAccountByEmail("trial@example.com")!;
    const answer = await checkoutConversionFor(trial.id);
    assert.equal(answer.status, "ready");
    if (answer.status !== "ready") return;
    assert.deepEqual([answer.conversion.kind, answer.conversion.transactionId, answer.conversion.value], ["signup", account.id, 15]);

    const invoice = { object: "invoice", status: "paid", customer: "cus_trial", subscription: "sub_trial", currency: "usd", amount_paid: 9900 };
    await webhook("invoice.paid", { ...invoice, id: "in_first", billing_reason: "subscription_cycle" });
    await webhook("invoice.paid", { ...invoice, id: "in_second", billing_reason: "subscription_cycle" });
    const first = (await records()).filter((r) => r.kind === "first_payment");
    assert.deepEqual(first.map((r) => [r.id, r.valueCents, r.click, r.sentAt]), [["in_first", 9900, { gbraid: "0AAAAAtest" }, undefined]]);
  });

  it("counts a free account once, even when it starts a trial later", async () => {
    const { markConversionSent, recordSignupConversion, signupConversionFor } = await import("./ad-conversions");
    const { upsertAccount } = await import("@/lib/accounts");
    const account = upsertAccount({ email: "free@example.com", source: "email_signup", markLogin: true, adClick: { gclid: "first_click" } });
    recordSignupConversion(account);
    assert.equal(signupConversionFor(account.id).status, "ready");
    markConversionSent({ accountId: account.id });
    await webhook("checkout.session.completed", session("free", { client_reference_id: "00000_gclid_second_click", payment_status: "no_payment_required", amount_total: 0 }));
    const mine = (await records()).filter((r) => r.accountId === account.id);
    assert.deepEqual(mine.map((r) => [r.kind, r.click?.gclid, r.stripeSubscriptionId]), [["signup", "second_click", "sub_free"]]);
    assert.equal(signupConversionFor(account.id).status, "none");
  });

  it("does not count an extra ZIP code, an unpaid checkout or something that is not a plan", async () => {
    const { recordCheckoutConversion } = await import("./ad-conversions");
    assert.equal(recordCheckoutConversion(session("addon", { metadata: { ypnus_plan: "extra_zip_monthly" } })), null);
    assert.equal(recordCheckoutConversion(session("unpaid", { payment_status: "unpaid" })), null);
    assert.equal(recordCheckoutConversion(session("other", { metadata: {} })), null);
  });

  it("asks Stripe when the webhook has not arrived, and says pending when it cannot", async () => {
    const { checkoutConversionFor } = await import("./ad-conversions");
    const late = session("late", { amount_total: 29900, metadata: { ypnus_tier: "exclusive", pricing: "2026-11" } });
    assert.deepEqual(await checkoutConversionFor(late.id, { retrieve: null }), { status: "pending" });
    const failing = async () => {
      throw new Error("no permission");
    };
    assert.deepEqual(await checkoutConversionFor(late.id, { retrieve: failing }), { status: "pending" });
    const open = await checkoutConversionFor(late.id, { retrieve: async () => session("late", { status: "open", payment_status: "unpaid" }) });
    assert.deepEqual(open, { status: "pending" });
    const answer = await checkoutConversionFor(late.id, { retrieve: async () => late });
    assert.equal(answer.status === "ready" && answer.conversion.value, 299);
    assert.deepEqual(await checkoutConversionFor("cs_live_<script>"), { status: "none" });
  });

  it("stops offering a conversion after a day", async () => {
    const { checkoutConversionFor } = await import("./ad-conversions");
    const old = session("old");
    await webhook("checkout.session.completed", old);
    assert.deepEqual(await checkoutConversionFor(old.id, { now: Date.now() + 2 * DAY }), { status: "none" });
  });

  it("hashes an email the way Google does", async () => {
    const { hashEmailForGoogle } = await import("./ad-conversions");
    const sha = (value: string) => createHash("sha256").update(value).digest("hex");
    assert.equal(hashEmailForGoogle("  Jane.Doe@Gmail.com "), sha("janedoe@gmail.com"));
    assert.equal(hashEmailForGoogle("Jane.Doe@Lender.com"), sha("jane.doe@lender.com"));
    assert.equal(hashEmailForGoogle("not an email"), undefined);
  });

  it("copies the click to Stripe only with a key, and survives a refusal", async () => {
    const { copyAdClickToStripe } = await import("./ad-conversions");
    const record = { id: "x", kind: "purchase", recordedAt: "", valueCents: 1, currency: "USD", stripeSubscriptionId: "sub_1", click: { gclid: "test_gclid_123" } } as const;
    assert.equal(await copyAdClickToStripe(record), false);
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push(`${url} ${init.body}`);
      return new Response("{}", { status: calls.length === 1 ? 200 : 403 });
    }) as typeof fetch;
    assert.equal(await copyAdClickToStripe(record, { secretKey: "rk_test", fetchImpl }), true);
    assert.equal(await copyAdClickToStripe(record, { secretKey: "rk_test", fetchImpl }), false);
    assert.equal(calls[0], "https://api.stripe.com/v1/subscriptions/sub_1 metadata%5Bgclid%5D=test_gclid_123");
  });

  it("writes nothing while the ids are unset, and the ZIP code is still read correctly", async () => {
    setIds(false);
    try {
      const { readDb } = await import("@/lib/db");
      const count = (await records()).length;
      const off = session("off", { client_reference_id: "93274_gclid_test_gclid_123" });
      await webhook("checkout.session.completed", off);
      assert.equal((await records()).length, count);
      assert.deepEqual(readDb().revenueSubscriptions.find((s) => s.stripeSubscriptionId === "sub_off")?.claimedZips, ["93274"]);
    } finally {
      setIds(true);
    }
  });

  it("leaves sales tax out of the value of a purchase and of a trial's first charge", async () => {
    const taxed = session("taxed", { amount_total: 10717, total_details: { amount_tax: 817, amount_discount: 0, amount_shipping: 0 } });
    await webhook("checkout.session.completed", taxed);
    assert.equal((await records()).find((r) => r.id === taxed.id)?.valueCents, 9900);

    await webhook("checkout.session.completed", session("taxedtrial", { payment_status: "no_payment_required", amount_total: 0 }));
    await webhook("invoice.paid", {
      object: "invoice", id: "in_taxed", status: "paid", customer: "cus_taxedtrial", subscription: "sub_taxedtrial", currency: "usd",
      amount_paid: 10717, total: 10717, total_excluding_tax: 9900, billing_reason: "subscription_cycle",
    });
    assert.equal((await records()).find((r) => r.id === "in_taxed")?.valueCents, 9900);
  });
});
