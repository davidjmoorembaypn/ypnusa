/**
 * A small, reviewed set of agency guideline summaries for licensed loan officers. Each entry names
 * its source so Cerebro can cite it. These are general program rules, not a lender's overlays:
 * every answer built from them tells the MLO to confirm against the current handbook and investor.
 *
 * The owner or a compliance reviewer should check these summaries against the current handbooks
 * before this tool is switched on for users; agencies revise them.
 */
export interface GuidelineEntry {
  id: string;
  topic: string;
  keywords: string[];
  source: string;
  summary: string;
}

export const GUIDELINES: readonly GuidelineEntry[] = [
  {
    id: "fha-down-payment-bankruptcy",
    topic: "FHA minimum investment and bankruptcy seasoning",
    keywords: ["fha", "3.5", "down payment", "bankruptcy", "chapter 7", "chapter 13", "seasoning", "discharge"],
    source: "HUD Handbook 4000.1, II.A.2 (minimum required investment) and II.A.4.a / II.A.5.a (bankruptcy)",
    summary:
      "FHA allows maximum financing (3.5% minimum required investment) with a minimum decision credit score of 580; scores of 500 to 579 are limited to 90% loan-to-value. Chapter 7: at least two years must have passed since the discharge date, with re-established good credit or no new credit obligations; an elapsed period of less than two years but not less than 12 months may be considered on a manually underwritten loan when the bankruptcy was caused by documented extenuating circumstances beyond the borrower's control. Chapter 13: at least 12 months of the payout period must have elapsed with satisfactory payment performance, and the borrower needs the court trustee's written permission to enter into the mortgage.",
  },
  {
    id: "va-residual-income-entitlement",
    topic: "VA residual income and entitlement",
    keywords: ["va", "residual income", "entitlement", "veteran", "coe", "certificate of eligibility", "funding fee"],
    source: "VA Lenders Handbook (VA Pamphlet 26-7), Chapter 4 (credit underwriting) and Chapter 3 (entitlement)",
    summary:
      "VA underwriting looks at two measures: the debt-to-income ratio and residual income, the money left each month after major obligations, taxes, and estimated maintenance and utilities. Required residual income comes from the VA tables by region, family size and loan amount. A ratio above 41% calls for closer review and a statement of compensating factors unless residual income exceeds the guideline by at least 20%. Entitlement is shown on the Certificate of Eligibility; a veteran with full entitlement has no VA loan limit, while one with remaining (partial) entitlement is limited by the county loan limit calculation. VA sets no minimum credit score; lenders apply their own.",
  },
  {
    id: "conventional-gift-funds",
    topic: "Conventional gift funds: who may give and how to document",
    keywords: ["conventional", "gift", "gift funds", "gift letter", "donor", "sourcing", "fannie", "freddie"],
    source: "Fannie Mae Selling Guide B3-4.3-04 (Personal Gifts); Freddie Mac Guide 5501.3",
    summary:
      "A gift may come from a relative (by blood, marriage, adoption or legal guardianship), a fiance or fiancee, or a domestic partner, and never from a party to the transaction such as the builder, seller or real estate agent. It needs a signed gift letter stating the dollar amount, that no repayment is expected, and the donor's name, address, phone and relationship. The lender must verify the funds: that they are in the donor's account or have been transferred to the borrower or the closing agent (for example a bank statement, a copy of the donor's check with the borrower's deposit slip, or the settlement statement showing receipt). Gifts are not allowed on an investment property. On a 2- to 4-unit principal residence or a second home with a loan-to-value above 80%, the borrower must put in at least 5% from their own funds.",
  },
  {
    id: "dti-limits",
    topic: "Debt-to-income ratio limits by program",
    keywords: ["dti", "debt to income", "debt-to-income", "ratio", "45", "50", "43", "manual", "du", "lpa", "aus"],
    source: "Fannie Mae Selling Guide B3-6-02 (Debt-to-Income Ratios); HUD Handbook 4000.1, II.A.5 (manual underwriting ratios)",
    summary:
      "Fannie Mae: a loan underwritten through Desktop Underwriter may be approved with a total debt-to-income ratio up to 50%. A manually underwritten loan is capped at 36%, or up to 45% when the borrower meets the credit score and reserve requirements in the Eligibility Matrix. FHA: automated approvals follow the TOTAL Scorecard finding; manually underwritten loans start at 31% housing and 43% total, rising as far as 40% and 50% with the compensating factors the handbook lists. A ratio at the edge of a limit is recalculated at final underwriting, so a new debt or a changed payment can turn an approval into a referral.",
  },
  {
    id: "rate-quote-disclosures",
    topic: "Quoting rates and APR: what advertising and disclosure rules require",
    keywords: ["apr", "rate lock", "lock", "quote", "guarantee", "rate", "loan estimate", "disclosure", "trid", "regulation z"],
    source: "Regulation Z, 12 CFR 1026.24 (advertising) and 1026.19(e) (Loan Estimate); Regulation N, 12 CFR Part 1014",
    summary:
      "A rate stated in an advertisement must be shown as an annual percentage rate using that term, and a trigger term such as a payment amount or a period of repayment requires the additional terms in 1026.24(d). A binding rate and its costs are given on the Loan Estimate, delivered within three business days of an application, and a lock is a commitment from the lender in writing. Regulation N prohibits misrepresenting a mortgage product's terms, including calling a rate fixed or guaranteed when it is not.",
  },
];

/** Entries that share the most words with the question, best first. Empty when nothing matches. */
export function searchGuidelines(query: string, limit = 2): GuidelineEntry[] {
  const text = query.toLowerCase();
  return GUIDELINES.map((entry) => ({ entry, score: entry.keywords.filter((keyword) => text.includes(keyword)).length }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((hit) => hit.entry);
}
