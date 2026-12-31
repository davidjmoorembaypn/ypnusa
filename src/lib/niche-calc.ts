import { monthlyPrincipalAndInterest } from "./home-calc";

/**
 * Math for the two borrower calculators: income a bank statement or 1099 lender might count, and
 * a short-term rental's income against its payment (DSCR). Both only add up what the visitor
 * types. Neither says whether anyone qualifies, and neither knows a rate: the visitor types one.
 *
 * The assumptions are ones lenders publish, read Dec 31 2026 (sources in NICHE_CALC_SOURCES).
 * Every lender sets its own, so each can be changed on the page.
 */

export type IncomeSource = "personal" | "business" | "1099";

/** Share of the money coming in that is set aside for business costs, as a starting point. */
export const DEFAULT_EXPENSE_PCT: Record<IncomeSource, number> = { personal: 0, business: 50, "1099": 10 };

/** Share of short-term rental income that is counted, as a starting point. */
export const DEFAULT_STR_COUNTED_PCT = 80;

export const NICHE_CALC_CHECKED_ON = "2026-12-31";

export interface CalcSource {
  label: string;
  href: string;
  says: string;
}

export const BANK_STATEMENT_SOURCES: readonly CalcSource[] = [
  {
    label: "Homebridge Access program overview (October 2025)",
    href: "https://www.homebridgewholesale.com/wp-content/uploads/2025/11/Access-Overview-10-28-25.pdf",
    says: "One method counts half of eligible business deposits, times the owner's share, divided by 12 or 24 months.",
  },
  {
    label: "theLender non-QM matrix (July 2025)",
    href: "https://wholesale.thelender.com/wp-content/uploads/2025/09/Non-QM-Matrix.pdf",
    says: "Uses 15%, 30% or 50% for business costs, depending on the kind of business, and 10% on 1099 income.",
  },
];

export const SHORT_TERM_RENTAL_SOURCES: readonly CalcSource[] = [
  {
    label: "Homebridge Access program overview (October 2025)",
    href: "https://www.homebridgewholesale.com/wp-content/uploads/2025/11/Access-Overview-10-28-25.pdf",
    says: "On a purchase, counts 80% of the projected yearly income, divided by 12.",
  },
  {
    label: "Axos Bank expanded guidelines (September 2024)",
    href: "https://assets.axos.com/o9ov1v03uwqk/6oMKwCocxNDHbzPfoA3spZ/fff824bfe6a1353e3aad1b4784729098/expanded_20program-guidelines",
    says: "Divides gross rental income by the full monthly payment, and counts 75% of market rent on some purchases.",
  },
];

const clamp = (value: number, min: number, max: number) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min);

export interface BankStatementInput {
  source: IncomeSource;
  /** Everything that counts as business income over the whole period. */
  totalDeposits: number;
  months: 12 | 24;
  expensePct: number;
  /** The borrower's share of the business. */
  ownershipPct: number;
}

export interface BankStatementResult {
  monthlyDeposits: number;
  monthlyExpenses: number;
  /** What is left after expenses, times the ownership share. */
  monthlyIncome: number;
  yearlyIncome: number;
}

export function bankStatementIncome(input: BankStatementInput): BankStatementResult {
  const monthlyDeposits = clamp(input.totalDeposits, 0, 1e9) / input.months;
  const monthlyExpenses = (monthlyDeposits * clamp(input.expensePct, 0, 100)) / 100;
  // A share of the business only matters when the money is the business's.
  const share = input.source === "business" ? clamp(input.ownershipPct, 0, 100) / 100 : 1;
  const monthlyIncome = (monthlyDeposits - monthlyExpenses) * share;
  return { monthlyDeposits, monthlyExpenses, monthlyIncome, yearlyIncome: monthlyIncome * 12 };
}

export interface ShortTermRentalInput {
  price: number;
  downPaymentPct: number;
  ratePct: number;
  termYears: number;
  nightlyRate: number;
  occupancyPct: number;
  /** Share of the income that is counted. */
  countedPct: number;
  yearlyTaxes: number;
  yearlyInsurance: number;
  monthlyHoa: number;
  /** Cleaning, supplies, platform and management fees, utilities. Not part of the DSCR. */
  monthlyOperating: number;
}

export interface ShortTermRentalResult {
  loanAmount: number;
  yearlyGross: number;
  monthlyGross: number;
  monthlyCounted: number;
  principalAndInterest: number;
  /** Principal, interest, taxes, insurance and HOA dues. */
  monthlyPayment: number;
  /** Counted income divided by the payment. Null when there is no payment to compare with. */
  dscr: number | null;
  /** All the income, less the payment and the running costs. Can be negative. */
  monthlyCashFlow: number;
  /** Occupancy at which the counted income equals the payment. Null when no occupancy would. */
  breakEvenOccupancyPct: number | null;
}

const NIGHTS = 365;

export function shortTermRental(input: ShortTermRentalInput): ShortTermRentalResult {
  const price = clamp(input.price, 0, 1e9);
  const loanAmount = price * (1 - clamp(input.downPaymentPct, 0, 100) / 100);
  const yearlyIfFull = clamp(input.nightlyRate, 0, 1e6) * NIGHTS;
  const yearlyGross = (yearlyIfFull * clamp(input.occupancyPct, 0, 100)) / 100;
  const monthlyGross = yearlyGross / 12;
  const counted = clamp(input.countedPct, 0, 100) / 100;
  const monthlyCounted = monthlyGross * counted;
  const principalAndInterest = monthlyPrincipalAndInterest(loanAmount, clamp(input.ratePct, 0, 25), clamp(input.termYears, 1, 40));
  const monthlyPayment = principalAndInterest + clamp(input.yearlyTaxes, 0, 1e8) / 12 + clamp(input.yearlyInsurance, 0, 1e8) / 12 + clamp(input.monthlyHoa, 0, 1e6);
  const countedIfFull = (yearlyIfFull / 12) * counted;
  const breakEven = countedIfFull > 0 ? (monthlyPayment / countedIfFull) * 100 : Number.POSITIVE_INFINITY;
  return {
    loanAmount,
    yearlyGross,
    monthlyGross,
    monthlyCounted,
    principalAndInterest,
    monthlyPayment,
    dscr: monthlyPayment > 0 ? monthlyCounted / monthlyPayment : null,
    monthlyCashFlow: monthlyGross - monthlyPayment - clamp(input.monthlyOperating, 0, 1e7),
    breakEvenOccupancyPct: breakEven <= 100 ? breakEven : null,
  };
}

/** Cut to two decimals, never rounded up: 0.999 must not read as 1.00. */
export function formatDscr(dscr: number): string {
  return (Math.floor(dscr * 100 + 1e-9) / 100).toFixed(2);
}

/** What the ratio means, in plain words. Never whether a loan would be made. */
export function dscrMeaning(dscr: number): string {
  const percent = Math.floor(dscr * 100 + 1e-9);
  if (percent >= 100) return percent === 100 ? "The counted income matches the monthly payment." : `The counted income is ${percent}% of the monthly payment, so it covers it with ${percent - 100}% to spare.`;
  return `The counted income is ${percent}% of the monthly payment, so it falls ${100 - percent}% short.`;
}
