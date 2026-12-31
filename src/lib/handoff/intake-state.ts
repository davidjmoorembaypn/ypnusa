import type { BorrowerAnswers, LoanPurpose, PropertyOccupancy } from "../types";

/**
 * What a borrower has told us so far, in one shape whatever door they came in by (the intake form,
 * Cerebro chat, a phone call, a partner). Used by the handoff card, the CRM link and the exports.
 *
 * Everything here is what the borrower said. Nothing is guessed, pulled or worked out from a
 * protected trait, and anything they didn't say is listed as still to ask.
 */

export interface IntakeState {
  purpose?: LoanPurpose;
  occupancy?: PropertyOccupancy;
  propertyType?: string;
  priceRange?: string;
  creditTier?: string;
  timeline?: string;
  zip?: string;
  /** Plain names of what a loan officer still has to ask, in the order to ask it. */
  missing: string[];
}

export const PURPOSE_LABEL: Record<LoanPurpose, string> = {
  purchase: "Purchase",
  refinance: "Refinance",
  cash_out_refinance: "Cash-out refinance",
  heloc: "Home equity line (HELOC)",
};

export const OCCUPANCY_LABEL: Record<PropertyOccupancy, string> = {
  primary_residence: "Primary home",
  second_home: "Second home",
  investment: "Investment property",
};

const PROPERTY_TYPE_LABEL: Record<string, string> = {
  single_family: "Single-family home",
  condo: "Condo",
  townhouse: "Townhouse",
  multi_family: "2 to 4 units",
  manufactured: "Manufactured home",
};

const CREDIT_LABEL: Record<string, string> = {
  "740-850": "740 or higher (self-reported)",
  "670-739": "670 to 739 (self-reported)",
  "620-669": "620 to 669 (self-reported)",
  "580-619": "Below 620 (self-reported)",
};

const TIMELINE_LABEL: Record<string, string> = {
  lt_30: "Under 30 days",
  "1_3_months": "1 to 3 months",
  "3_6_months": "3 to 6 months",
  "6_plus_months": "More than 6 months",
  researching: "Still researching",
  unsure: "Not sure yet",
};

export const propertyTypeLabel = (value: string | undefined) => (value ? (PROPERTY_TYPE_LABEL[value] ?? value) : undefined);
export const creditLabel = (value: string | undefined) => (value ? (CREDIT_LABEL[value] ?? value) : undefined);
export const timelineLabel = (value: string | undefined) => (value ? (TIMELINE_LABEL[value] ?? value) : undefined);

function purposeOf(answers: BorrowerAnswers): LoanPurpose | undefined {
  if (answers.loanPurpose) return answers.loanPurpose;
  if (answers.loanProgram === "HELOC") return "heloc";
  return answers.purchaseRefiIntent === "purchase" || answers.purchaseRefiIntent === "refinance" ? answers.purchaseRefiIntent : undefined;
}

export function intakeState(answers: BorrowerAnswers): IntakeState {
  const purpose = purposeOf(answers);
  const amount = answers.targetLoanAmountUsd;
  const priceRange = answers.priceRange?.trim() || (amount && amount > 0 ? `About $${Math.round(amount).toLocaleString("en-US")}` : undefined);
  const creditTier = answers.estimatedCreditBand && answers.estimatedCreditBand !== "unknown" ? answers.estimatedCreditBand : undefined;
  const zip = /^\d{5}$/.test(answers.zip?.trim() ?? "") ? answers.zip!.trim() : undefined;
  const missing = [
    purpose ? "" : "What the loan is for",
    zip ? "" : "Property ZIP code",
    answers.occupancy ? "" : "How they will use the property",
    priceRange ? "" : "Price range or loan amount",
    answers.timeline ? "" : "Timeline",
    creditTier ? "" : "Credit range",
    answers.propertyType ? "" : "Property type",
  ].filter(Boolean);
  return { purpose, occupancy: answers.occupancy, propertyType: answers.propertyType, priceRange, creditTier, timeline: answers.timeline, zip, missing };
}
