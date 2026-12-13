import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { ContentIngestionPanel } from "@/components/intelligence/content-ingestion-panel";

export const metadata: Metadata = {
  title: "Import website content",
  robots: { index: false, follow: false },
};

export default async function ContentDashboardPage() {
  await requireSession("/dashboard/content");

  return (
    <DashboardShell
      eyebrow="Advanced tools"
      title="Import website content"
      description="Paste a page from your website (HTML or Markdown) to pull out its headings, sections and offers so you can reuse them."
    >
      <ContentIngestionPanel />
    </DashboardShell>
  );
}
