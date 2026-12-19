import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cancelStripeSubscription } from "./stripe-cancel";

const reply = (status: number, body: unknown = {}) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("cancelStripeSubscription", () => {
  it("does nothing without a secret key, and says why", async () => {
    const result = await cancelStripeSubscription("sub_1", { secretKey: " ", fetchImpl: reply(200) });
    assert.deepEqual(result, { cancelled: false, reason: "STRIPE_SECRET_KEY is not set." });
  });

  it("sends one DELETE to that subscription", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method });
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    assert.deepEqual(await cancelStripeSubscription("sub_1", { secretKey: "k", fetchImpl }), { cancelled: true });
    assert.deepEqual(calls, [{ url: "https://api.stripe.com/v1/subscriptions/sub_1", method: "DELETE" }]);
  });

  it("treats a plan that is already gone as done, and reports other refusals", async () => {
    assert.deepEqual(await cancelStripeSubscription("sub_1", { secretKey: "k", fetchImpl: reply(404, { error: { code: "resource_missing" } }) }), { cancelled: true });
    const refused = await cancelStripeSubscription("sub_1", { secretKey: "k", fetchImpl: reply(403, { error: { code: "permission_denied" } }) });
    assert.equal(refused.cancelled, false);
  });

  it("rejects an id that is not a subscription id", async () => {
    assert.equal((await cancelStripeSubscription("../customers", { secretKey: "k", fetchImpl: reply(200) })).cancelled, false);
  });
});
