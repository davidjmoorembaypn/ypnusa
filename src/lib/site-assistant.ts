/**
 * Where the floating Cerebro appears on the public site, and who it talks to there.
 *
 * Cerebro is on every public page. It stays off the signed-in app (dashboard, portal, admin,
 * onboarding, billing), the sign-in pages, embeds, and loan officers' own pages under /lo/, which
 * carry their own chat. Pages written for home buyers and homeowners get the borrower greeting;
 * everything else is written for loan officers.
 */

import type { Lang } from "@/lib/lang";

export type SiteAssistantAudience = "loan_officer" | "borrower";

const HIDDEN_PREFIXES = [
  "/dashboard",
  "/portal",
  "/admin",
  "/login",
  "/logout",
  "/onboarding",
  "/account",
  "/billing",
  "/embed",
  "/offline",
  "/assistant",
  "/lo/",
  "/open-house/",
  "/unsubscribe",
  "/api",
  "/wp-",
  "/agents/",
  // The ZIP code check owns this page: nothing may float over it (owner, Dec 31 2026).
  "/claim-your-zip-code",
];

const BORROWER_PREFIXES = ["/mortgage-loans", "/self-employed-mortgage", "/zip/", "/mortgage-broker", "/tools", "/es/"];

function startsWithSegment(pathname: string, prefix: string): boolean {
  if (prefix.endsWith("/") || prefix.endsWith("-")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** null when Cerebro should not float on this page. */
export function siteAssistantFor(pathname: string | null | undefined): { audience: SiteAssistantAudience; funnelSource: string; pageLang?: Lang } | null {
  const path = (pathname || "/").split(/[?#]/)[0] || "/";
  if (HIDDEN_PREFIXES.some((prefix) => startsWithSegment(path, prefix))) return null;
  const audience: SiteAssistantAudience = BORROWER_PREFIXES.some((prefix) => startsWithSegment(path, prefix)) ? "borrower" : "loan_officer";
  const section = path === "/" ? "home" : path.split("/")[1].replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "home";
  return { audience, funnelSource: path === "/" ? "homepage_floating_widget" : `site_widget_${section}`, ...(section === "es" ? { pageLang: "es" as const } : {}) };
}

/** The question the public Cerebro opens with for loan officers, above the one-tap answers below. */
export const LOAN_OFFICER_CHALLENGE_QUESTION = "What's your biggest challenge in getting and closing loans?";

/**
 * One-tap answers to that question. Each is sent to Cerebro as the visitor's first message,
 * so it is written the way a loan officer would say it.
 */
export const LOAN_OFFICER_CHALLENGE_STARTERS = [
  "Getting more borrower leads",
  "Getting more Realtor referrals",
  "Turning leads into applications",
  "Getting borrowers to the closing table",
  "Following up with leads",
  "Finding opportunities in my market",
] as const;
