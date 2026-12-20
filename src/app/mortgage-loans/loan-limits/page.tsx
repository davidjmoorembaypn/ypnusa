import type { Metadata } from "next";
import { LoanLimitsHubPage } from "@/components/loan-limits/loan-limits-pages";
import { LOAN_LIMITS_HUB_PATH } from "@/lib/loan-limits";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = marketingMetadata({
  title: "Conforming & FHA Loan Limits by County, 2026–2027",
  description: "Look up 2026 and 2027 conforming and FHA loan limits by state, county or ZIP code, from FHFA and HUD data. Plain-English guide.",
  path: LOAN_LIMITS_HUB_PATH,
  absoluteTitle: true,
});

export default function LoanLimitsRoute() {
  return <LoanLimitsHubPage />;
}
