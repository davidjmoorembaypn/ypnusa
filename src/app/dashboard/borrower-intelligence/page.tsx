import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { BorrowerIntelligencePanel } from "@/components/intelligence/borrower-intelligence-panel";

export const metadata: Metadata = {
  title: "Borrower Intelligence",
  robots: { index: false, follow: false },
};

export default async function BorrowerIntelligenceDashboardPage() {
  await requireSession("/dashboard/borrower-intelligence");

  return (
    <DashboardShell
      eyebrow="Advanced tools"
      title="Borrower intelligence"
      description="Estimates what kind of borrower a visitor is, and how likely they are to sign up or need a follow-up."
    >
      <BorrowerIntelligencePanel />
    </DashboardShell>
  );
}
