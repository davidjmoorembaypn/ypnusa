import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  planParams,
  trackCalculatorEmbedCopied,
  trackCerebroDemoStarted,
  trackPlanLockClicked,
  trackSeatChecked,
  trackSeatClaimClicked,
  trackSeatWaitlistJoined,
  trackTrialStarted,
  trackZipCodeChecked,
} from "./conversion-events";

test("plan details carry the public plan name and price, not the internal id alone", () => {
  assert.deepEqual(planParams("growth"), { plan_id: "growth", plan_tier: "Pro", plan_price_monthly: 99 });
  assert.deepEqual(planParams("pro"), { plan_id: "pro", plan_tier: "Growth", plan_price_monthly: 199 });
  assert.deepEqual(planParams("elite"), { plan_id: "elite", plan_tier: "Exclusive", plan_price_monthly: 299 });
});

test("each event is sent once, documented, and free of personal details", () => {
  const sent: Array<[string, Record<string, unknown>]> = [];
  const g = globalThis as { window?: unknown };
  g.window = { gtag: (_: string, name: string, params: Record<string, unknown>) => sent.push([name, params]) };
  try {
    trackZipCodeChecked("home", true);
    trackCerebroDemoStarted("home");
    trackCalculatorEmbedCopied("home", true);
    trackTrialStarted("growth", "home");
    trackPlanLockClicked("elite", "home", "prepaid_5y", false);
    trackPlanLockClicked("growth", "upgrade_panel", "extra_zip_yearly", true);
    trackSeatChecked("claim_your_zip_code", "not_open");
    trackSeatClaimClicked("claim_your_zip_code", "open");
    trackSeatWaitlistJoined("claim_your_zip_code", "claimed");
  } finally {
    delete g.window;
  }
  assert.deepEqual(sent.map(([name]) => name), ["zip_code_checked", "cerebro_demo_started", "calculator_embed_copied", "trial_started", "plan_lock_clicked", "plan_lock_clicked", "zip_seat_checked", "zip_seat_claim_clicked", "zip_seat_waitlist_joined"]);
  assert.deepEqual(
    [sent[5][1].plan_tier, sent[5][1].plan_price_monthly],
    ["Extra ZIP code", 79],
  );
  const doc = readFileSync("docs/ANALYTICS_EVENTS.md", "utf8");
  for (const [name, params] of sent) {
    assert.ok(doc.includes(`\`${name}\``), name);
    for (const key of Object.keys(params)) {
      assert.ok(doc.includes(`\`${key}\``), `${name}.${key} is not documented`);
      assert.ok(!/^(zip|email|name|phone|nmls)$/.test(key), key);
    }
  }
});

test("without Analytics on the page the calls do nothing", () => {
  assert.doesNotThrow(() => trackZipCodeChecked("home", false));
});
