import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { FunnelBuilderPanel } from "@/components/intelligence/funnel-builder-panel";

export const metadata: Metadata = {
  title: "Funnel Builder",
  robots: { index: false, follow: false },
};

export default async function FunnelsDashboardPage() {
  await requireSession("/dashboard/funnels");

  return (
    <DashboardShell
      eyebrow="Advanced tools"
      title="Funnel builder"
      description="Turn one piece of content into a landing page outline, three emails, social posts and a Google Business Profile post."
    >
      <FunnelBuilderPanel />
    </DashboardShell>
  );
}
