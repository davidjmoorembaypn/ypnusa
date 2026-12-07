import type { ReactNode } from "react";
import { getSession } from "@/lib/auth";
import { officerForEmail, queueViewFor } from "@/lib/cerebro-queue";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { getPricingTier, PRICING_TIER_ORDER } from "@/lib/pricing";
import { DashboardChromeProvider } from "./chrome-context";
import { DashboardNav, type DashboardNavItem } from "./dashboard-nav";
import { SessionWatch } from "./session-watch";

/**
 * Wraps every signed-in loan officer page (dashboard, portal, billing, account) in the same
 * top menu. Signed-out visitors get the page alone: each page sends them to sign in itself.
 */
export async function OfficerChrome({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) return <>{children}</>;

  const entitlement = resolveEntitlement(session);
  const isAdmin = session.role === "admin";
  const plan = getPricingTier(entitlement.tier);
  const trialing = entitlement.status === "trialing";
  const planLabel = isAdmin ? "Admin" : `${plan.name} plan${trialing ? " · trial" : ""}`;
  const onTopPlan = entitlement.tier === PRICING_TIER_ORDER[PRICING_TIER_ORDER.length - 1];
  const showUpgrade = !isAdmin && (!isPaidEntitlement(entitlement) || trialing || !onTopPlan);

  const queueOfficer = officerForEmail(session.email);
  const waiting = queueOfficer ? queueViewFor(queueOfficer).waiting.length : 0;

  const items: DashboardNavItem[] = [
    { href: "/dashboard", label: "Home", match: ["/dashboard"] },
    { href: "/dashboard/borrowers", label: "My borrowers", match: ["/dashboard/borrowers"] },
    { href: "/dashboard/approvals", label: "Waiting for OK", match: ["/dashboard/approvals"], badge: waiting || undefined },
    { href: "/portal/live-chats", label: "Live chats", match: ["/portal"] },
    { href: "/portal/appointments", label: "Appointments & calendar", match: ["/portal/appointments"] },
    { href: "/dashboard/listings", label: "Google & listings", match: ["/dashboard/listings", "/dashboard/local-seo", "/dashboard/website-seo"] },
    { href: "/dashboard#all-tools", label: "All tools", match: [] },
    { href: "/billing", label: "Plan & billing", match: ["/billing"] },
    { href: "/account", label: "Account", match: ["/account"] },
  ];

  return (
    <DashboardChromeProvider>
      <SessionWatch />
      <DashboardNav items={items} email={session.email ?? ""} planLabel={planLabel} showUpgrade={showUpgrade} />
      {children}
    </DashboardChromeProvider>
  );
}
