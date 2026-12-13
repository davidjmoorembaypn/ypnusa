import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { SiloOverviewPanel } from "@/components/intelligence/silo-overview-panel";

export const metadata: Metadata = {
  title: "Content Silos",
  robots: { index: false, follow: false },
};

export default async function SilosDashboardPage() {
  await requireSession("/dashboard/silos");

  return (
    <DashboardShell
      eyebrow="Advanced tools"
      title="Content silos"
      description="Your imported content grouped by topic, with a suggested page layout for each group."
    >
      <SiloOverviewPanel />
    </DashboardShell>
  );
}
