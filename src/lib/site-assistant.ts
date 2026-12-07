/**
 * Where the floating Cerebro appears on the public site, and who it talks to there.
 *
 * Cerebro is on every public page. It stays off the signed-in app (dashboard, portal, admin,
 * onboarding, billing), the sign-in pages, embeds, and loan officers' own pages under /lo/, which
 * carry their own chat. Pages written for home buyers and homeowners get the borrower greeting;
 * everything else is written for loan officers.
 */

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
  "/unsubscribe",
  "/api",
  "/wp-",
  "/agents/",
];

const BORROWER_PREFIXES = ["/mortgage-loans", "/self-employed-mortgage", "/zip/", "/mortgage-broker", "/tools"];

function startsWithSegment(pathname: string, prefix: string): boolean {
  if (prefix.endsWith("/") || prefix.endsWith("-")) return pathname.startsWith(prefix);
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** null when Cerebro should not float on this page. */
export function siteAssistantFor(pathname: string | null | undefined): { audience: SiteAssistantAudience; funnelSource: string } | null {
  const path = (pathname || "/").split(/[?#]/)[0] || "/";
  if (HIDDEN_PREFIXES.some((prefix) => startsWithSegment(path, prefix))) return null;
  const audience: SiteAssistantAudience = BORROWER_PREFIXES.some((prefix) => startsWithSegment(path, prefix)) ? "borrower" : "loan_officer";
  const section = path === "/" ? "home" : path.split("/")[1].replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "home";
  return { audience, funnelSource: path === "/" ? "homepage_floating_widget" : `site_widget_${section}` };
}
