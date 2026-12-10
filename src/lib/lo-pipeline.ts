/**
 * Math for the free loan officer income calculator (/tools/loan-officer-income-calculator).
 * Pure functions with the visitor's own numbers: nothing here is a benchmark, a forecast or a
 * promise of leads or loans. Kept apart from the component so it is unit-tested.
 */

export interface PipelineInputs {
  /** Yearly income goal from closed loans, in dollars. */
  incomeGoal: number;
  /** Average loan amount, in dollars. */
  loanAmount: number;
  /** Compensation in basis points of the loan amount (100 = 1%). */
  bps: number;
  /** Share of leads that close, as a percent (3 = 3%). */
  closeRatePct: number;
  /** What one purchased lead costs, in dollars. 0 when they buy none. */
  costPerLead: number;
}

export interface PipelinePlan {
  compPerLoan: number;
  loansPerYear: number;
  /** One decimal. */
  loansPerMonth: number;
  /** Whole leads a month needed at the close rate, rounded up. */
  leadsPerMonth: number;
  /** Conversations a week to work that many leads, rounded up. */
  leadsPerWeek: number;
  /** Yearly spend if every lead were bought at costPerLead. */
  yearlyLeadSpend: number;
  /** Lead spend as a whole percent of the income goal. */
  leadSpendPctOfGoal: number;
}

export const PIPELINE_DEFAULTS: PipelineInputs = {
  incomeGoal: 150_000,
  loanAmount: 350_000,
  bps: 100,
  closeRatePct: 3,
  costPerLead: 40,
};

const WEEKS_PER_MONTH = 52 / 12;

/** Null until every input is usable, so the UI never shows a misleading 0 or Infinity. */
export function buildPipelinePlan(input: PipelineInputs): PipelinePlan | null {
  const { incomeGoal, loanAmount, bps, closeRatePct, costPerLead } = input;
  const finite = [incomeGoal, loanAmount, bps, closeRatePct, costPerLead].every((n) => Number.isFinite(n));
  if (!finite || incomeGoal <= 0 || loanAmount <= 0 || bps <= 0 || closeRatePct <= 0 || closeRatePct > 100 || costPerLead < 0) {
    return null;
  }
  const compPerLoan = (loanAmount * bps) / 10_000;
  const loansPerYear = Math.ceil(incomeGoal / compPerLoan);
  const loansPerMonth = Math.round((loansPerYear / 12) * 10) / 10;
  const leadsPerMonth = Math.ceil(loansPerYear / 12 / (closeRatePct / 100));
  const leadsPerWeek = Math.ceil(leadsPerMonth / WEEKS_PER_MONTH);
  const yearlyLeadSpend = leadsPerMonth * 12 * costPerLead;
  return {
    compPerLoan,
    loansPerYear,
    loansPerMonth,
    leadsPerMonth,
    leadsPerWeek,
    yearlyLeadSpend,
    leadSpendPctOfGoal: Math.round((yearlyLeadSpend / incomeGoal) * 100),
  };
}

/** Parses a typed money or number field ("$350,000" -> 350000). Blank or junk gives NaN. */
export function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[$,%\s]/g, "");
  if (cleaned === "") return Number.NaN;
  return Number(cleaned);
}

/** Estimated acquisition spend per funded loan using the lead source's own cost and close rate. */
export function costPerFundedLoan(costPerLead: number, closeRatePct: number): number | null {
  if (!Number.isFinite(costPerLead) || costPerLead < 0 || closeRatePct <= 0 || closeRatePct > 100) return null;
  const result = costPerLead / (closeRatePct / 100);
  return Number.isFinite(result) ? result : null;
}
