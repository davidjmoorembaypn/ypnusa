import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { ConversionInsightsPanel } from "@/components/intelligence/conversion-insights-panel";

export const metadata: Metadata = {
  title: "Conversion Insights",
  robots: { index: false, follow: false },
};

export default async function ConversionDashboardPage() {
  await requireSession("/dashboard/conversion");

  return (
    <DashboardShell
      eyebrow="Advanced tools"
      title="Conversion insights"
      description="ZIP code demand, likely life events, and which calls to action fit a visitor."
    >
      <ConversionInsightsPanel />
    </DashboardShell>
  );
}
