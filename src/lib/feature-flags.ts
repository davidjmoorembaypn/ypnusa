import { redirect } from "next/navigation";
import { readDb } from "@/lib/db";

/**
 * Parts of the site the owner can switch off at /admin/site without a release. Everything is on
 * unless the owner turned it off. Sign-in, pricing, checkout, legal pages and the ZIP code checker
 * are deliberately not here: switching one of those off would lock people out or stop sales.
 *
 * A switched-off page sends visitors to `fallback` with a temporary redirect, so search engines
 * keep the address and it comes back when the page does. It also leaves the sitemap.
 */
export const FEATURE_FLAGS = [
  { id: "home_live_demo", name: "Live Cerebro demo", note: "The try-it box on the homepage, /cerebro and the probate guide.", path: null, fallback: null },
  { id: "home_sticky_zip_bar", name: "Homepage bottom ZIP code bar", note: "The bar that follows visitors down the homepage.", path: null, fallback: null },
  { id: "tool_equity", name: "Home equity calculator", note: "/tools/equity", path: "/tools/equity", fallback: "/mortgage-payment-calculator" },
  { id: "tool_roi", name: "Marketing ROI calculator", note: "/roi", path: "/roi", fallback: "/pricing" },
  { id: "tool_income", name: "Loan officer income calculator", note: "/tools/loan-officer-income-calculator", path: "/tools/loan-officer-income-calculator", fallback: "/roi" },
  { id: "tool_gbp", name: "Google profile optimizer", note: "/tools/gbp-optimizer", path: "/tools/gbp-optimizer", fallback: "/features" },
  { id: "tool_social_writer", name: "Social post writer", note: "/tools/social-writer", path: "/tools/social-writer", fallback: "/features" },
] as const;

export type FeatureFlagId = (typeof FEATURE_FLAGS)[number]["id"];

/** On unless switched off. A data file that can't be read means on: the site keeps working. */
export function isFeatureOn(id: FeatureFlagId): boolean {
  try {
    return !readDb().adminControls.flagsOff.includes(id);
  } catch {
    return true;
  }
}

/** Call at the top of a switchable page. */
export function requireFeature(id: FeatureFlagId): void {
  if (isFeatureOn(id)) return;
  let target: string = FEATURE_FLAGS.find((flag) => flag.id === id)?.fallback ?? "/";
  // A fallback that is itself off would bounce visitors around (or in a circle): go home instead.
  const next = FEATURE_FLAGS.find((flag) => flag.path === target);
  if (next && !isFeatureOn(next.id)) target = "/";
  redirect(target);
}

/** Addresses of switched-off pages, for the sitemap. */
export function switchedOffPaths(): Set<string> {
  return new Set(FEATURE_FLAGS.flatMap((flag) => (flag.path && !isFeatureOn(flag.id) ? [flag.path] : [])));
}
