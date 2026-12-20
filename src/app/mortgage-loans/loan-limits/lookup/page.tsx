import type { Metadata } from "next";
import { LoanLimitsLookupPage } from "@/components/loan-limits/loan-limits-pages";
import { LOAN_LIMITS_HUB_PATH } from "@/lib/loan-limits";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...marketingMetadata({
    title: "Loan Limits by ZIP Code",
    description: "Look up the 2026 and 2027 conforming loan limit for the county a ZIP code is in.",
    path: `${LOAN_LIMITS_HUB_PATH}/lookup`,
  }),
  robots: { index: false, follow: true },
};

export default async function LoanLimitsLookupRoute({ searchParams }: { searchParams: Promise<{ zip?: string | string[] }> }) {
  const { zip } = await searchParams;
  return <LoanLimitsLookupPage zip={Array.isArray(zip) ? zip[0] : zip} />;
}
