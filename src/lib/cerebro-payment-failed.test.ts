import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "loanpilot-payment-failed-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.RESEND_API_KEY = "re_test";
delete process.env.STRIPE_CUSTOMER_PORTAL_URL;
fs.writeFileSync(path.join(dataDir, "store.json"), JSON.stringify({ demoRequests: [] }));

// Nothing leaves this computer: every email the test "sends" lands in this list.
const sent: string[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (_url, init) => {
  sent.push(String((JSON.parse(String(init?.body)) as { html: string }).html));
  return Response.json({ id: "email_test" });
};
after(() => {
  globalThis.fetch = realFetch;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

it("the failed-payment email links to the invoice, or to the billing portal, never to the /billing page", async () => {
  const { applyFulfillmentEvent } = await import("./fulfillment");
  const { notifyPaymentFailed } = await import("./cerebro-payment-failed");
  const { CUSTOMER_PORTAL_URL } = await import("./site");
  await applyFulfillmentEvent({
    stripeCustomerId: "cus_late",
    stripeSubscriptionId: "sub_late",
    eventType: "customer.subscription.updated",
    subscriptionStatus: "past_due",
    tier: "growth",
    customerEmail: "late@example.com",
    eventCreatedAt: 1_000,
    eventId: "evt_late",
  });

  await notifyPaymentFailed("sub_late", "https://invoice.stripe.com/i/test");
  await notifyPaymentFailed("sub_late", undefined);
  assert.equal(sent.length, 2);
  assert.ok(sent[0].includes('href="https://invoice.stripe.com/i/test"'));
  assert.ok(sent[1].includes(`href="${CUSTOMER_PORTAL_URL}"`));
  assert.ok(!sent[1].includes("ypnus.com/billing"));
});
