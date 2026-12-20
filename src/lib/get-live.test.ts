import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RevenueSubscriptionRecord } from "@/lib/types";
import { nextMonthlyChargeDate, summarizeGetLive } from "./get-live";

function plan(overrides: Partial<RevenueSubscriptionRecord>): RevenueSubscriptionRecord {
  return {
    id: "sub_1",
    createdAt: "2026-12-20T18:00:00.000Z",
    startedAt: "2026-12-20T18:00:00.000Z",
    tier: "growth",
    status: "active",
    source: "stripe_webhook",
    claimedZips: ["93291"],
    monthlyPriceCents: 9900,
    ...overrides,
  };
}

describe("the Get live card summary", () => {
  it("a paid plan with a ZIP code says it is locked and names the next monthly charge", () => {
    const summary = summarizeGetLive(plan({}), new Date("2026-12-21T09:00:00.000Z"));
    assert.deepEqual(summary.zip, { kind: "locked", zip: "93291" });
    assert.equal(summary.nextCharge?.cents, 9900);
    assert.equal(summary.nextCharge?.on.toISOString().slice(0, 10), "2027-01-20");
  });

  it("a paid plan with no ZIP code asks them to pick one", () => {
    assert.deepEqual(summarizeGetLive(plan({ claimedZips: [] })).zip, { kind: "needs_zip" });
  });

  it("a trial says the ZIP code locks at the first payment, never that it is locked", () => {
    const summary = summarizeGetLive(plan({ status: "trialing", claimedZips: [], pendingZip: "93291" }));
    assert.deepEqual(summary.zip, { kind: "locks_at_payment", zip: "93291" });
    assert.equal(summary.nextCharge, undefined);
  });

  it("names no next charge for yearly, prepaid, add-on or unusual prices", () => {
    assert.equal(summarizeGetLive(plan({ monthlyPriceCents: 8250 })).nextCharge, undefined);
    assert.equal(summarizeGetLive(plan({ expiresAt: "2031-12-20T00:00:00.000Z" })).nextCharge, undefined);
    assert.equal(summarizeGetLive(plan({ lifetimeMonths: 60 })).nextCharge, undefined);
    assert.equal(summarizeGetLive(plan({ addon: "extra_zip", monthlyPriceCents: 7900 })).nextCharge, undefined);
    assert.equal(summarizeGetLive(plan({ monthlyPriceCents: undefined })).nextCharge, undefined);
  });

  it("moves a charge day that a shorter month lacks to that month's last day", () => {
    const next = nextMonthlyChargeDate("2026-12-31T12:00:00.000Z", new Date("2027-01-05T00:00:00.000Z"));
    assert.equal(next?.toISOString().slice(0, 10), "2027-01-31");
    const feb = nextMonthlyChargeDate("2026-12-31T12:00:00.000Z", new Date("2027-02-01T00:00:00.000Z"));
    assert.equal(feb?.toISOString().slice(0, 10), "2027-02-28");
  });

  it("returns nothing for an unreadable start date", () => {
    assert.equal(nextMonthlyChargeDate("not a date"), null);
  });
});
