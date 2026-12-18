import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { ContentGeneratorPanel } from "@/components/intelligence/content-generator-panel";

export const metadata: Metadata = {
  title: "Quick templates",
  robots: { index: false, follow: false },
};

export default async function IntelligenceDashboardPage() {
  await requireSession("/dashboard/intelligence");

  return (
    <DashboardShell
      eyebrow="Advanced tools"
      title="Quick templates"
      description="Fill in a few words to get a starting draft for a post, an email, a Google Business Profile update or a page outline. For writing in your own voice, ask Cerebro on your dashboard."
    >
      <ContentGeneratorPanel />
    </DashboardShell>
  );
}
