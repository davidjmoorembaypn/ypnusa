import { CURRENT_PAID_TIER_IDS, PUBLIC_MONTHLY_PRICE_CENTS, getPricingTier } from "@/lib/pricing";
import { compensationPerLoanCents } from "@/lib/roi";

/**
 * Third-party lead-response figures shown on the demand report, /cerebro and /pricing.
 * Every figure was read at its source on BENCHMARKS_CHECKED_ON, and says what that source
 * measured, which is often narrower than how the number is quoted. Don't add a figure without
 * opening the original, and label seller estimates as estimates.
 */
export const BENCHMARKS_CHECKED_ON = "2026-12-19";

export interface LeadBenchmark {
  id: string;
  figure: string;
  /** Short label for the stat strip. */
  label: string;
  /** What the source measured. */
  measured: string;
  source: string;
  url: string;
  /** What the figure does not show. */
  limit: string;
  kind: "study" | "vendor-estimate";
}

export const LEAD_BENCHMARKS: readonly LeadBenchmark[] = [
  {
    id: "no-response",
    figure: "40%",
    label: "of mortgage companies tested never replied to a web inquiry",
    measured: "Insellerate filled in the website contact forms of 489 mortgage companies. 40% never responded. The average response time was 19 hours.",
    source: "Insellerate, Speed to Contact study (published by 2022)",
    url: "https://mortgageinnovators.com/wp-content/uploads/2022/01/MI-X-Insellerate-Make-More-of-Your-Leads-v3.pdf",
    limit: "Counts companies, not individual leads. Insellerate sells lead follow-up software.",
    kind: "study",
  },
  {
    id: "one-minute",
    figure: "391%",
    label: "more likely to convert when called within one minute",
    measured: "Prospects called within one minute of their inquiry were 391% more likely to convert than those called any time later.",
    source: "Velocify (now ICE Mortgage Technology), 2016",
    url: "https://www.prnewswire.com/news-releases/velocify-research-shows-time-of-day-has-minimal-impact-on-sales-effectiveness-consider-quick-and-strategic-follow-up-instead-300275320.html",
    limit: "Covers several industries, not only mortgage. Shows a link, not proof that speed alone caused the difference.",
    kind: "study",
  },
  {
    id: "five-minutes",
    figure: "21x",
    label: "higher odds of qualifying a lead called in 5 minutes rather than 30",
    measured: "The odds of qualifying a web lead were 21 times higher when the first call came within 5 minutes instead of 30.",
    source: "Lead Response Management study, 2007 (James Oldroyd, then at MIT, with InsideSales.com)",
    url: "https://www.mortech.com/hs-fs/hub/25649/file-13535879-pdf/docs/mit_study.pdf",
    limit: "Data from six companies, not mortgage specific. About qualifying a lead, not closing a loan.",
    kind: "study",
  },
  {
    id: "one-lender",
    figure: "77%",
    label: "of mortgage borrowers applied to only one lender or broker",
    measured: "About 77% of borrowers surveyed applied to only one lender or broker.",
    source: "Consumer Financial Protection Bureau, January 2015",
    url: "https://files.consumerfinance.gov/f/201501_cfpb_consumers-mortgage-shopping-experience.pdf",
    limit: "Does not say the first lender to reply gets the application.",
    kind: "study",
  },
  {
    id: "after-hours",
    figure: "~40%",
    label: "of online mortgage inquiries may arrive after business hours",
    measured: "Mortgage software companies commonly quote about 40%. The roundup linked here puts it at 30% to 50%.",
    source: "Mortgage CRM and software vendor estimates",
    url: "https://ainora.lt/blog/mortgage-lead-response-time-statistics-2026",
    limit: "We found no published study behind this figure.",
    kind: "vendor-estimate",
  },
  {
    id: "shared-leads",
    figure: "0.5–2%",
    label: "of shared leads may become closed loans",
    measured: "One lead company estimates 0.5% to 2%, or about 50 to 200 shared leads per closed loan. Sellers' estimates for exclusive leads are higher but range widely, from about 3% to 30%.",
    source: "LeadPops and other lead seller estimates",
    url: "https://leadpops.com/blog/mortgage-lead-conversion-rates",
    limit: "Estimates from companies that sell leads or lead tools, not studies. Not a YPN USA result.",
    kind: "vendor-estimate",
  },
];

/** The figures in the stat strip: the four with a published study behind them. */
export const STAT_STRIP = LEAD_BENCHMARKS.filter((row) => row.kind === "study");

/** Owner's required wording beside every placement. */
export const BENCHMARK_DISCLAIMER =
  "Industry benchmarks cited from published third-party studies (Insellerate, Velocify/ICE Mortgage Technology, MIT/InsideSales.com, CFPB, and mortgage CRM reports) for educational context only. Not a promise or guarantee of leads, loans, or income.";

export const AFTER_HOURS_SHARE = 0.4;
export const NO_RESPONSE_SHARE = 0.4;

export interface MissedLeadIllustration {
  afterHours: number;
  unanswered: number;
  commissionCents: number;
  plans: Array<{ tierId: string; name: string; monthlyCents: number; monthsCovered: number }>;
}

/**
 * Counts and one loan's commission only. The two counts overlap, so they are never added, and
 * nothing here turns a missed inquiry into lost dollars: no source supports that conversion.
 */
export function missedLeadIllustration(
  inquiries: number | null,
  loanAmountDollars: number | null,
  bps: number | null,
): MissedLeadIllustration | null {
  const commissionCents = compensationPerLoanCents({ mode: "bps", loanAmountDollars, bps, flatDollars: null });
  if (inquiries === null || commissionCents === null) return null;
  return {
    afterHours: Math.round(inquiries * AFTER_HOURS_SHARE),
    unanswered: Math.round(inquiries * NO_RESPONSE_SHARE),
    commissionCents,
    plans: CURRENT_PAID_TIER_IDS.map((tierId) => ({
      tierId,
      name: getPricingTier(tierId).name,
      monthlyCents: PUBLIC_MONTHLY_PRICE_CENTS[tierId],
      monthsCovered: Math.floor(commissionCents / PUBLIC_MONTHLY_PRICE_CENTS[tierId]),
    })),
  };
}
