import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { TerritoryPanel } from "@/components/intelligence/territory-panel";

export const metadata: Metadata = {
  title: "ZIP code availability",
  robots: { index: false, follow: false },
};

export default async function TerritoriesDashboardPage() {
  await requireSession("/dashboard/territories");

  return (
    <DashboardShell
      eyebrow="Your market"
      title="ZIP code availability"
      description="See whether a ZIP code is open, already yours, or taken, and what to do next."
    >
      <TerritoryPanel />
    </DashboardShell>
  );
}
