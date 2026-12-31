import { zipToState } from "../compliance/zip-state";
import type { DraftLoan } from "./draft-loan";
import type { HandoffCard } from "./handoff-card";
import { intakeState } from "./intake-state";
import type { BorrowerLeadRecord, LoanPurpose, PropertyOccupancy } from "../types";

/**
 * A lead as a MISMO 3.4 XML file, for loan origination systems that import one. It is a lead
 * export, not a loan application: it holds only what the borrower said, in the standard fields
 * where the standard has one, and everything else in a clearly named extension.
 *
 * Left out on purpose:
 * - Social Security number, birth date and every demographic field. We never collect them.
 * - The loan amount, unless the loan officer types it (draft-loan.ts): the intake asks for "home
 *   price or loan amount", so it isn't known which it is. The borrower's own words go in the
 *   extension instead of a guess in a loan field.
 * - Rates and terms. YPN USA never quotes them.
 */

const MISMO_NAMESPACE = "http://www.mismo.org/residential/2009/schemas";
const YPN_NAMESPACE = "https://ypnus.com/schemas/lead/1";
/** The full identifier in Fannie Mae's own sample files; importers can check it. */
export const MISMO_MODEL = "3.4.032420160128";

type Child = string | null;

function escapeXml(value: string): string {
  return value
    // Characters XML 1.0 doesn't allow at all, even escaped.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** A value element, or nothing when there is no value. */
function leaf(name: string, value: string | number | boolean | undefined): Child {
  const text = value === undefined ? "" : escapeXml(String(value)).trim();
  return text ? `<${name}>${text}</${name}>` : null;
}

/** A container element, or nothing when everything in it is empty. */
function group(name: string, children: Child[], attributes = ""): Child {
  const inside = children.filter((child): child is string => child !== null);
  return inside.length > 0 ? `<${name}${attributes}>${inside.join("")}</${name}>` : null;
}

const USAGE: Record<PropertyOccupancy, string> = { primary_residence: "PrimaryResidence", second_home: "SecondHome", investment: "Investment" };
const PURPOSE: Record<LoanPurpose, string> = { purchase: "Purchase", refinance: "Refinance", cash_out_refinance: "Refinance", heloc: "Other" };

function mortgageType(program: string): string | undefined {
  if (program === "FHA" || program === "VA") return program;
  return program === "CONVENTIONAL" || program === "JUMBO" ? "Conventional" : undefined;
}

/** First and last name only when there are clearly two parts; the full name always goes along. */
function nameParts(fullName: string | undefined): { first?: string; last?: string; full?: string } {
  const full = fullName?.replace(/\s+/g, " ").trim() || undefined;
  const parts = full?.split(" ") ?? [];
  return parts.length === 2 ? { first: parts[0], last: parts[1], full } : { full };
}

const dollars = (value: number | undefined) => value?.toFixed(2);

/** What is on record per channel right now, after any opt-out. */
export interface ExportConsent {
  email: boolean;
  text: boolean;
  call: boolean;
  automatedCall: boolean;
}

/** One dwelling for sure. "2 to 4 units" doesn't say how many, so it is left for the loan officer. */
const ONE_UNIT = new Set(["single_family", "condo", "townhouse", "manufactured"]);

export function mismoLeadXml(lead: BorrowerLeadRecord, card: HandoffCard, consent: ExportConsent, now: Date = new Date(), draft?: DraftLoan): string {
  const answers = lead.answers;
  const state = intakeState(answers);
  const name = draft ? { first: draft.firstName, last: draft.lastName, full: `${draft.firstName} ${draft.lastName}` } : nameParts(answers.name);
  // A purchase has a contract price; anything else has the home's estimated value.
  const purchase = state.purpose === "purchase";
  const digits = answers.phone?.replace(/\D/g, "") ?? "";
  const phone = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;

  const deal = group("DEAL", [
    group("COLLATERALS", [
      group("COLLATERAL", [
        group("SUBJECT_PROPERTY", [
          group("ADDRESS", [leaf("AddressLineText", draft?.street), leaf("CityName", draft?.city), leaf("PostalCode", state.zip), leaf("StateCode", state.zip ? (zipToState(state.zip) ?? undefined) : undefined)]),
          group("PROPERTY_DETAIL", [leaf("FinancedUnitCount", state.propertyType && ONE_UNIT.has(state.propertyType) ? 1 : undefined), leaf("PropertyUsageType", state.occupancy && USAGE[state.occupancy])]),
          group("PROPERTY_VALUATIONS", [group("PROPERTY_VALUATION", [group("PROPERTY_VALUATION_DETAIL", [leaf("PropertyValuationAmount", dollars(draft?.homeValueUsd))])])]),
          group("SALES_CONTRACTS", [group("SALES_CONTRACT", [group("SALES_CONTRACT_DETAIL", [leaf("SalesContractAmount", purchase ? dollars(draft?.homeValueUsd) : undefined)])])]),
        ]),
      ], ' SequenceNumber="1"'),
    ]),
    group("LOANS", [
      group("LOAN", [
        group("LOAN_DETAIL", [leaf("HELOCIndicator", state.purpose === "heloc" ? true : undefined)]),
        group("REFINANCE", [leaf("RefinanceCashOutDeterminationType", state.purpose === "cash_out_refinance" ? "CashOut" : undefined)]),
        group("TERMS_OF_LOAN", [
          leaf("BaseLoanAmount", dollars(draft?.loanAmountUsd)),
          leaf("LoanPurposeType", state.purpose ? PURPOSE[state.purpose] : "Unknown"),
          leaf("LoanPurposeTypeOtherDescription", state.purpose === "heloc" ? "HELOC" : undefined),
          leaf("MortgageType", mortgageType(answers.loanProgram)),
        ]),
      ], ' LoanRoleType="SubjectLoan" SequenceNumber="1"'),
    ]),
    group("PARTIES", [
      group("PARTY", [
        group("INDIVIDUAL", [
          group("CONTACT_POINTS", [
            group("CONTACT_POINT", [group("CONTACT_POINT_EMAIL", [leaf("ContactPointEmailValue", answers.email)])]),
            group("CONTACT_POINT", [group("CONTACT_POINT_TELEPHONE", [leaf("ContactPointTelephoneValue", phone)])]),
          ]),
          group("NAME", [leaf("FirstName", name.first), leaf("FullName", name.full), leaf("LastName", name.last)]),
        ]),
        group("ROLES", [group("ROLE", [group("ROLE_DETAIL", [leaf("PartyRoleType", "Borrower")])], ' SequenceNumber="1"')]),
      ], ' SequenceNumber="1"'),
    ]),
  ]);

  const extension = group("ypn:LEAD", [
    leaf("ypn:LeadIdentifier", lead.id),
    leaf("ypn:ReceivedDatetime", lead.createdAt),
    leaf("ypn:LoanProgramOfInterest", answers.loanProgram),
    leaf("ypn:PropertyType", state.propertyType),
    leaf("ypn:PriceRangeStated", state.priceRange),
    leaf("ypn:TimelineStated", state.timeline),
    leaf("ypn:CreditRangeSelfReported", state.creditTier),
    leaf("ypn:EmailConsentIndicator", consent.email),
    leaf("ypn:TextConsentIndicator", consent.text),
    leaf("ypn:CallConsentIndicator", consent.call),
    leaf("ypn:AutomatedCallConsentIndicator", consent.automatedCall),
    leaf("ypn:ReadinessScore", card.readiness),
    leaf("ypn:Notice", "Lead information as stated by the borrower. Not a loan application, credit decision or commitment to lend."),
  ]);

  const body = [
    group("ABOUT_VERSIONS", [
      group("ABOUT_VERSION", [leaf("CreatedDatetime", now.toISOString()), leaf("DataVersionIdentifier", "YPN USA lead export 2")]),
    ]),
    group("DEAL_SETS", [group("DEAL_SET", [group("DEALS", [deal])])]),
    group("EXTENSION", [group("OTHER", [extension])]),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n${group("MESSAGE", body, ` xmlns="${MISMO_NAMESPACE}" xmlns:ypn="${YPN_NAMESPACE}" MISMOReferenceModelIdentifier="${MISMO_MODEL}"`)}\n`;
}
