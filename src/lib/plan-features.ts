/**
 * Which plan a feature needs, enforced on the server. The answer is read from the plan table
 * the pricing page shows (PLAN_ENTITLEMENTS in pricing.ts), so the site and the server cannot
 * disagree: a feature is on a plan exactly when that plan's column is not a dash.
 *
 * Column keys are tier ids, which are not the public names: growth = Pro, pro = Growth,
 * elite = Exclusive. Always show `planNameFor(...)`, never the id.
 */
import type { NextResponse } from "next/server";
import { resolveEntitlement, tierAtLeast, type Entitlement } from "./entitlements";
import { jsonError, type ApiErrorEnvelope } from "./http";
import { getPricingTier, PLAN_ENTITLEMENTS, type PlanEntitlementRow, type PricingTierId } from "./pricing";
import type { SessionPayload } from "./session";

/** Each gated feature and the pricing-table row that decides it. */
const FEATURE_ROW = {
  live_lead_delivery: "Live lead delivery",
  borrower_messaging: "Cerebro emails opted-in borrowers for you",
  calendar_and_crm: "Calendar booking + CRM mirroring",
  zip_page: "Local page for your ZIP code",
  consent_vault: "Consent records vault with download",
  portable_website: "Portable MLO website",
  city_pages: "Local city pages for your market (on your website)",
  past_clients: "Past-client list review",
  open_house_kit: "Open house kit (page, payment example and QR flyer)",
  priority_lead_delivery: "Priority lead delivery",
  priority_zip_addon: "Priority ZIP code add-on access",
  unlimited_automation: "Unlimited automation runs",
  white_glove_onboarding: "White-glove onboarding",
} as const satisfies Record<string, string>;

export type PlanFeature = keyof typeof FEATURE_ROW;
export const PLAN_FEATURES = Object.keys(FEATURE_ROW) as PlanFeature[];

const NOT_INCLUDED = "—";
const COLUMNS: ReadonlyArray<keyof Omit<PlanEntitlementRow, "label">> = ["free", "growth", "pro", "elite"];

function rowFor(feature: PlanFeature): PlanEntitlementRow {
  const row = PLAN_ENTITLEMENTS.find((item) => item.label === FEATURE_ROW[feature]);
  // A renamed pricing row must be renamed here too; failing loudly beats silently opening a feature.
  if (!row) throw new Error(`No pricing-table row for plan feature "${feature}".`);
  return row;
}

/** The lowest plan that includes the feature. */
export function minTierFor(feature: PlanFeature): PricingTierId {
  const row = rowFor(feature);
  const first = COLUMNS.find((column) => row[column] !== NOT_INCLUDED);
  if (!first) throw new Error(`Plan feature "${feature}" is on no plan.`);
  return first;
}

/** The plan's public name ("Pro", "Growth", "Exclusive"), never its internal id. */
export function planNameFor(feature: PlanFeature): string {
  return getPricingTier(minTierFor(feature)).name;
}

export function hasFeature(entitlement: Entitlement, feature: PlanFeature): boolean {
  return tierAtLeast(entitlement, minTierFor(feature));
}

/**
 * For an API route: null when the signed-in account's plan includes the feature, else a 402 that
 * names the plan to upgrade to. An admin passes. Call after the sign-in check.
 */
export function requireFeatureOrError(session: SessionPayload | null | undefined, feature: PlanFeature): NextResponse<ApiErrorEnvelope> | null {
  if (session?.role === "admin") return null;
  if (hasFeature(resolveEntitlement(session), feature)) return null;
  return jsonError(`This is part of the ${planNameFor(feature)} plan and higher.`, 402, "UPGRADE_REQUIRED");
}
