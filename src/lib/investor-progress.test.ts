import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import type { PaymentConversionRecord, RevenueSubscriptionRecord } from "@/lib/types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-investor-progress-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.ADMIN_EMAILS = "owner@example.com";
delete process.env.DATABASE_URL;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

const NOW = Date.parse("2026-12-26T12:00:00Z");
const plan = (id: string, over: Partial<RevenueSubscriptionRecord> = {}): RevenueSubscriptionRecord => ({
  id, createdAt: "2026-12-10T00:00:00Z", startedAt: "2026-12-10T00:00:00Z", tier: "growth", status: "active", source: "stripe_webhook",
  stripeCustomerId: `cus_${id}`, stripeSubscriptionId: `stripe_${id}`, ownerEmail: `${id}@example.com`, claimedZips: [], ...over,
});
const payment = (id: string, amountPaidCents = 9900): PaymentConversionRecord => ({
  id: `in_${id}`, eventId: `evt_${id}`, recordedAt: "2026-12-10T00:00:00Z", paidAt: "2026-12-10T00:00:00Z", stripeCustomerId: `cus_${id}`, stripeSubscriptionId: `stripe_${id}`, amountPaidCents, currency: "usd",
});

test("counts only customers who have really paid", async () => {
  const { countProgress } = await import("./investor-progress");
  const plans = [
    plan("paid", { claimedZips: ["93277"] }), // $99.99 list price, counted as $99
    plan("intro", { monthlyPriceCents: 9900 }), // no ZIP code yet, but a payment is on file
    plan("addon", { ownerEmail: "PAID@example.com", addon: "extra_zip", monthlyPriceCents: 7900, claimedZips: ["93291"] }), // money, not a second subscriber
    plan("prepaid", { expiresAt: "2031-12-10T00:00:00Z", claimedZips: ["90210"] }), // a subscriber, not monthly revenue
    plan("trial", { status: "trialing", pendingZip: "93292" }),
    plan("unpaid"), // first payment never went through
    plan("cancelled", { status: "cancelled", claimedZips: ["93293"] }),
    plan("demo", { source: "seed", claimedZips: ["78701"] }),
    plan("owner", { claimedZips: ["93618"] }), // under an ADMIN_EMAILS address
    plan("sub_075eefa9-20eb-4128-93c0-2fe9180df45e", { claimedZips: ["93654"] }), // the company's own test purchase
  ];
  const payments = [payment("paid"), payment("intro", 1900), payment("trial", 0), payment("owner")];
  const ledger = new Set(["93277", "93291", "90210", "93618", "93654"]);
  assert.deepEqual(countProgress({ revenueSubscriptions: plans, paymentConversions: payments }, ledger, NOW), {
    payingSubscribers: 3,
    monthlyRevenueDollars: 99 + 99 + 79,
    exclusiveZipCodesClaimed: 3,
  });
});

test("the endpoint returns totals only, and the date moves only when a number does", async () => {
  const { GET } = await import("@/app/api/investors/progress/route");
  const { getInvestorProgress } = await import("./investor-progress");
  const { writeDb } = await import("./db");
  const first = getInvestorProgress(NOW);
  assert.equal(first?.payingSubscribers, 0);
  assert.equal(first?.lastUpdated, new Date(NOW).toISOString());

  const DAY = 86_400_000;
  assert.equal(getInvestorProgress(NOW + DAY)?.lastUpdated, first?.lastUpdated, "same numbers, same date");
  writeDb((db) => {
    db.revenueSubscriptions.push(plan("secretname", { claimedZips: ["93277"] }));
  });
  const later = getInvestorProgress(NOW + 2 * DAY);
  assert.deepEqual([later?.payingSubscribers, later?.monthlyRevenueDollars, later?.milestonePercent, later?.exclusiveZipCodesClaimed], [1, 99, 1, 1]);
  assert.equal(later?.lastUpdated, new Date(NOW + 2 * DAY).toISOString());

  const response = await GET(new Request("https://ypnus.com/api/investors/progress"));
  assert.equal(response.headers.get("cache-control"), "public, max-age=60");
  const text = await response.text();
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ["exclusiveZipCodesClaimed", "lastUpdated", "milestoneDollars", "milestonePercent", "monthlyRevenueDollars", "ok", "payingSubscribers", "seedAllocationStatus"]);
  assert.doesNotMatch(text, /secretname|@|93277|cus_|stripe_/);
});

test("the page keeps the notice and labels the milestone as a scenario model", () => {
  const page = fs.readFileSync("src/app/investors/page.tsx", "utf8");
  assert.match(page, /<InvestorProgressTracker \/>/);
  assert.match(page, /\{INVESTORS_NOTICE\}/);
  const tracker = fs.readFileSync("src/components/investor-progress-tracker.tsx", "utf8");
  assert.match(tracker, /scenario model, not a guarantee/);
  assert.match(tracker, /TRACKER_UNAVAILABLE\}/);
});
