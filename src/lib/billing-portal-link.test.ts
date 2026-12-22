import assert from "node:assert/strict";
import { it } from "node:test";

it("links to YPN USA's own billing portal, not the ToInvested one on the same Stripe account", async () => {
  delete process.env.STRIPE_CUSTOMER_PORTAL_URL;
  const { CUSTOMER_PORTAL_URL } = await import("./site");
  assert.match(CUSTOMER_PORTAL_URL, /^https:\/\/billing\.stripe\.com\/p\/login\/\w+$/);
  assert.ok(!CUSTOMER_PORTAL_URL.endsWith("7sYcN41NEc3L7i96GG3AY00"));
});
