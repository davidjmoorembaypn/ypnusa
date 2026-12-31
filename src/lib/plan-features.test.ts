/** Plan limits are enforced on the server, and match the pricing table row for row. */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-plan-features-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("plan features", async () => {
  const { hasFeature, minTierFor, PLAN_FEATURES, planNameFor, requireFeatureOrError } = await import("./plan-features");
  const { PLAN_ENTITLEMENTS } = await import("./pricing");
  type Session = NonNullable<Parameters<typeof requireFeatureOrError>[0]>;
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const session = (tier: Session["tier"], subscriptionStatus: Session["subscriptionStatus"] = "active", role: Session["role"] = "mlo" as Session["role"]): Session =>
    ({ sub: `user_${tier ?? "none"}`, email: `${tier ?? "none"}-${subscriptionStatus}@lender.test`, role, iat: 0, exp: 0, tier, subscriptionStatus }) as Session;
  const allowed = (who: Session | null, feature: (typeof PLAN_FEATURES)[number]) => requireFeatureOrError(who, feature) === null;

  // Public plan name -> internal tier id. The ids are not the names.
  const PLANS = { Free: "free", Pro: "growth", Growth: "pro", Exclusive: "elite" } as const;

  it("names the plan each feature starts on, by its public name", () => {
    assert.deepEqual(
      Object.fromEntries(PLAN_FEATURES.map((feature) => [feature, planNameFor(feature)])),
      {
        live_lead_delivery: "Pro",
        borrower_messaging: "Pro",
        calendar_and_crm: "Pro",
        zip_page: "Pro",
        consent_vault: "Pro",
        portable_website: "Growth",
        city_pages: "Growth",
        past_clients: "Growth",
        open_house_kit: "Growth",
        priority_lead_delivery: "Growth",
        priority_zip_addon: "Exclusive",
        unlimited_automation: "Exclusive",
        white_glove_onboarding: "Exclusive",
      },
    );
  });

  it("agrees with every cell of the pricing table", () => {
    const labelOf: Record<string, string> = {
      portable_website: "Portable MLO website",
      priority_zip_addon: "Priority ZIP code add-on access",
      calendar_and_crm: "Calendar booking + CRM mirroring",
    };
    for (const [feature, label] of Object.entries(labelOf)) {
      const row = PLAN_ENTITLEMENTS.find((item) => item.label === label)!;
      for (const [plan, tier] of Object.entries(PLANS)) {
        const onPlan = row[tier] !== "—";
        assert.equal(hasFeature({ tier, status: "active", hasVerifiedClaim: true }, feature as never), onPlan, `${feature} on ${plan}`);
      }
    }
  });

  it("rejects a call from a plan that does not include the feature, with the plan to move to", async () => {
    const cases: Array<[keyof typeof PLANS, (typeof PLAN_FEATURES)[number], boolean]> = [
      ["Free", "calendar_and_crm", false],
      ["Pro", "calendar_and_crm", true],
      ["Pro", "portable_website", false],
      ["Growth", "portable_website", true],
      ["Growth", "priority_lead_delivery", true],
      ["Growth", "priority_zip_addon", false],
      ["Growth", "unlimited_automation", false],
      ["Exclusive", "priority_zip_addon", true],
      ["Exclusive", "white_glove_onboarding", true],
    ];
    for (const [plan, feature, expected] of cases) assert.equal(allowed(session(PLANS[plan]), feature), expected, `${plan} -> ${feature}`);

    const refused = requireFeatureOrError(session(PLANS.Pro), "portable_website")!;
    assert.equal(refused.status, 402);
    assert.deepEqual(await refused.json(), { ok: false, error: "This is part of the Growth plan and higher.", code: "UPGRADE_REQUIRED" });
  });

  it("treats a lapsed, cancelled or missing plan as Free, lets a trial in, and lets an admin through", () => {
    for (const status of ["past_due", "canceled", "none"] as const) assert.equal(allowed(session(PLANS.Exclusive, status as never), "calendar_and_crm"), false, status);
    assert.equal(allowed(session(PLANS.Pro, "trialing" as never), "calendar_and_crm"), true);
    assert.equal(allowed(session(undefined), "calendar_and_crm"), false);
    assert.equal(allowed(null, "calendar_and_crm"), false);
    assert.equal(allowed(session(undefined, "none" as never, "admin" as never), "white_glove_onboarding"), true);
  });

  it("every gated feature has a pricing-table row", () => {
    for (const feature of PLAN_FEATURES) assert.doesNotThrow(() => minTierFor(feature), feature);
  });
});
