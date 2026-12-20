import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoanLimitsStatePage } from "@/components/loan-limits/loan-limits-pages";
import { LOAN_LIMIT_STATES, getLoanLimitState, isLoanLimitStateIndexable, loanLimitStatePath } from "@/lib/loan-limits";
import { marketingMetadata } from "@/lib/seo";

type Params = { params: Promise<{ state: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return LOAN_LIMIT_STATES.map((s) => ({ state: s.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { state: slug } = await params;
  const state = getLoanLimitState(slug);
  if (!state) notFound();
  const meta = marketingMetadata({
    title: `${state.name} Loan Limits by County, 2026–2027`,
    description: `${state.name} conforming loan limits for 2026 and 2027 by county, from FHFA data, with links to FHA limits. Plain-English guide.`,
    path: loanLimitStatePath(state),
    absoluteTitle: true,
  });
  // A state where every county is at the baseline is one identical table, so it stays out of search.
  return isLoanLimitStateIndexable(state.code) ? meta : { ...meta, robots: { index: false, follow: true } };
}

export default async function LoanLimitsStateRoute({ params }: Params) {
  const { state: slug } = await params;
  const state = getLoanLimitState(slug);
  if (!state) notFound();
  return <LoanLimitsStatePage state={state} />;
}
