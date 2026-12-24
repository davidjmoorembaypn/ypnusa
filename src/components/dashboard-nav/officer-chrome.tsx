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

  // Five places, not nine: everything a loan officer opens less than once a week is under More.
  const items: DashboardNavItem[] = [
    { href: "/dashboard", label: "Today", match: ["/dashboard"], exact: true },
    { href: "/dashboard/borrowers", label: "Borrowers", match: ["/dashboard/borrowers"] },
    { href: "/dashboard/approvals", label: "Messages", match: ["/dashboard/approvals", "/portal/live-chats"], badge: waiting || undefined },
    { href: "/portal/appointments", label: "Calendar", match: ["/portal/appointments"] },
    { href: "/dashboard/tools", label: "More", match: ["/dashboard", "/portal", "/billing", "/account"] },
  ];

  return (
    <DashboardChromeProvider>
      <SessionWatch />
      <DashboardNav items={items} email={session.email ?? ""} planLabel={planLabel} showUpgrade={showUpgrade} />
      {children}
    </DashboardChromeProvider>
  );
}
