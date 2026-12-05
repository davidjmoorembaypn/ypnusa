import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { AutopilotPanel } from "@/components/autopilot/autopilot-panel";

export const metadata: Metadata = {
  title: "Website Autopilot",
  robots: { index: false, follow: false },
};

export default async function WebsiteAutopilotPage() {
  await requireSession("/dashboard/autopilot");

  return (
    <DashboardShell
      eyebrow="Growth automation"
      title="Website Autopilot"
      description="Cerebro reads your real website, tells you what already works, and rewrites only what holds it back, with a before-and-after preview. You choose what to use; nothing on your site changes on its own."
    >
      <AutopilotPanel />
    </DashboardShell>
  );
}
