import { BANK_STATEMENT_SOURCES, SHORT_TERM_RENTAL_SOURCES, type CalcSource } from "@/lib/niche-calc";
import { BANK_STATEMENT_PATH, DSCR_PATH, SELF_EMPLOYED_HUB_PATH } from "@/content/self-employed-loans";

/**
 * The two borrower calculator pages: bank statement income, and short-term rental DSCR.
 * General facts only. No rates, and never whether someone qualifies.
 */

export const BANK_STATEMENT_CALC_PATH = "/tools/bank-statement-income-calculator";
export const SHORT_TERM_RENTAL_CALC_PATH = "/tools/short-term-rental-calculator";
export const NICHE_CALC_LAST_MODIFIED = "2026-12-31";

export interface CalculatorPageContent {
  path: string;
  /** Whole title tag, 60 characters at most. */
  title: string;
  description: string;
  name: string;
  eyebrow: string;
  h1: string;
  intro: string;
  stepsHeading: string;
  steps: ReadonlyArray<{ name: string; text: string }>;
  sources: readonly CalcSource[];
  faqs: ReadonlyArray<{ q: string; a: string }>;
  related: ReadonlyArray<{ label: string; href: string }>;
  funnelSource: string;
}

export const BANK_STATEMENT_CALC: CalculatorPageContent = {
  path: BANK_STATEMENT_CALC_PATH,
  title: "Bank Statement Loan Income Calculator | YPN USA",
  description: "Self-employed or paid on 1099s? Estimate the monthly income a bank statement lender might count, from 12 or 24 months of deposits. Free, no sign-up.",
  name: "Bank Statement Loan Income Calculator",
  eyebrow: "For self-employed buyers",
  h1: "What income could your bank statements show?",
  intro: "Bank statement loans use your deposits instead of your tax returns. Type in what came in over 12 or 24 months to see the monthly income a lender might count.",
  stepsHeading: "How lenders turn deposits into income",
  steps: [
    { name: "Add up the deposits that count.", text: "Lenders leave out transfers between your own accounts, loans, refunds and gifts." },
    { name: "Take off business costs.", text: "For business statements, many lenders take off a set share. Some accept a letter from your CPA that shows a lower one." },
    { name: "Apply your share.", text: "If you own 60% of the business, 60% of what is left counts as yours." },
    { name: "Divide by the months.", text: "The total is spread over 12 or 24 months. A longer period can smooth out a slow season." },
  ],
  sources: BANK_STATEMENT_SOURCES,
  faqs: [
    {
      q: "How do lenders calculate income from bank statements?",
      a: "They add up the eligible deposits over 12 or 24 months, take off a share for business costs, apply your ownership share, and divide by the number of months. Each lender sets its own share for costs.",
    },
    {
      q: "What expense factor do bank statement lenders use?",
      a: "It depends on the lender and the business. In guidelines we read on December 31, 2026, one lender uses 50% for business accounts, and another uses 15%, 30% or 50% depending on the kind of business. A CPA letter can sometimes support a different share.",
    },
    {
      q: "Do personal bank statements count in full?",
      a: "Often the eligible deposits are counted without taking off costs, because the business usually paid its costs first. Lenders commonly ask for a few business statements too, to see that the business has its own account.",
    },
    {
      q: "Can I use 1099 income instead of bank statements?",
      a: "Some lenders have a separate 1099 program that uses one or two years of 1099 forms and takes off a smaller share for costs. A loan officer can tell you which fits how you are paid.",
    },
    {
      q: "Does this tell me if I can get a loan?",
      a: "No. It only does the income math with the numbers you type. A lender also looks at your credit, savings, down payment and debts, and only the lender can decide.",
    },
  ],
  related: [
    { label: "How bank statement loans work", href: BANK_STATEMENT_PATH },
    { label: "Short-term rental calculator", href: SHORT_TERM_RENTAL_CALC_PATH },
    { label: "Self-employed and investor mortgages in the Central Valley", href: SELF_EMPLOYED_HUB_PATH },
  ],
  funnelSource: "tools-bank-statement",
};

export const SHORT_TERM_RENTAL_CALC: CalculatorPageContent = {
  path: SHORT_TERM_RENTAL_CALC_PATH,
  title: "Short-Term Rental DSCR Calculator (Airbnb, Vrbo) | YPN USA",
  description: "Buying a short-term rental? Compare its booking income with the full monthly payment, see the DSCR, cash flow and break-even nights. Free, no sign-up.",
  name: "Short-Term Rental DSCR Calculator",
  eyebrow: "For rental property investors",
  h1: "Would the bookings cover the payment?",
  intro: "DSCR lenders compare a rental's income with its monthly payment instead of looking at your pay. Type in the nightly rate and the costs to see how a short-term rental compares.",
  stepsHeading: "How the math works",
  steps: [
    { name: "Booking income.", text: "The nightly rate, times the nights booked in a year, divided by 12." },
    { name: "What the lender counts.", text: "Many lenders count only part of short-term income, because it goes up and down with the season." },
    { name: "The full payment.", text: "Principal and interest, plus property taxes, insurance and any HOA dues." },
    { name: "The DSCR.", text: "Counted income divided by the full payment. At 1.00 they are equal. Cleaning and management costs are not in the DSCR, so look at what is left over too." },
  ],
  sources: SHORT_TERM_RENTAL_SOURCES,
  faqs: [
    {
      q: "How is DSCR calculated for a short-term rental?",
      a: "Divide the monthly rental income the lender counts by the full monthly payment: principal, interest, taxes, insurance and HOA dues. If the lender counts $3,000 and the payment is $2,500, the DSCR is 1.20.",
    },
    {
      q: "How much Airbnb income do DSCR lenders count?",
      a: "It varies. In guidelines we read on December 31, 2026, one lender counts 80% of projected yearly income on a purchase, and another counts 75% of market rent on some purchases. Some lenders only use long-term rent.",
    },
    {
      q: "Do I need a booking history?",
      a: "For a home you already rent out, lenders commonly ask for 12 months of payout records. For a purchase, some accept a market estimate of the income or the appraiser's rent figure.",
    },
    {
      q: "Does a DSCR of 1.00 mean I break even?",
      a: "Not quite. DSCR leaves out cleaning, supplies, booking site fees, management and utilities. The calculator shows what is left after those costs on its own line.",
    },
    {
      q: "Are short-term rentals allowed everywhere?",
      a: "No. Cities, counties and HOAs can limit or ban them, and lenders check. Look up the local rules before you count on the income.",
    },
  ],
  related: [
    { label: "How DSCR loans work", href: DSCR_PATH },
    { label: "Bank statement income calculator", href: BANK_STATEMENT_CALC_PATH },
    { label: "Self-employed and investor mortgages in the Central Valley", href: SELF_EMPLOYED_HUB_PATH },
  ],
  funnelSource: "tools-short-term-rental",
};
