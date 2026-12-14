import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { defaultFeedZip } from "@/lib/lead-feed";
import { DashboardShell } from "@/components/intelligence/dashboard-shell";
import { ZipMarketTrendCard } from "@/components/intelligence/zip-market-trend-card";

export const metadata: Metadata = {
  title: "Market trend for your ZIP code",
  robots: { index: false, follow: false },
};

export default async function MarketTrendDashboardPage({ searchParams }: { searchParams: Promise<{ zip?: string | string[] }> }) {
  const session = await requireSession("/dashboard/market-trend");
  const { zip } = await searchParams;
  const asked = (Array.isArray(zip) ? zip[0] : zip)?.trim();
  // Opens on the loan officer's own ZIP code; any other ZIP code can be typed in.
  const ownZip = defaultFeedZip({ userId: session.sub, email: session.email ?? "" });

  return (
    <DashboardShell
      eyebrow="Your market"
      title="Market trend for your ZIP code"
      description="How home lending changed year over year in the area around your ZIP code: purchase and refinance loans, plus FHA and VA where the records have them."
    >
      <ZipMarketTrendCard zip={asked || ownZip || undefined} ownZip={ownZip} />
    </DashboardShell>
  );
}
