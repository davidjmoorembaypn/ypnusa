/**
 * The capped set of ZIP code pages that may be indexed without a paying loan officer, and the
 * county facts shown on them.
 *
 * DO NOT grow this into a bulk list. The sitemap warning stands: tens of thousands of thin ZIP
 * pages put this site in Google's "Crawled - currently not indexed" queue once already. A ZIP code
 * page is indexable only if it is on this list, has a hand-written profile, or is actively claimed
 * (see src/lib/zip-index.ts). Add a ZIP code here only with real, checked local content.
 */

export type CentralValleyCounty = "Fresno County" | "Tulare County" | "Kings County" | "Madera County";

export interface FlagshipZip {
  zip: string;
  city: string;
  county: CentralValleyCounty;
  /**
   * Another ZIP code page in the same city that carries the indexed page for that city. Set on
   * the extra ZIP codes of Visalia, Clovis and Fresno: their pages were nearly word for word the
   * same as the city's main ZIP code page (Nov 25 audit), which Google can treat as duplicate
   * content. They keep their county facts and render "noindex, follow" until a loan officer
   * claims the ZIP code, then index like any claimed ZIP code.
   */
  sameCityAs?: string;
}

/** 15 flagship Central Valley ZIP codes; 9 of them have indexed pages (see sameCityAs). */
export const FLAGSHIP_ZIPS: readonly FlagshipZip[] = [
  { zip: "93618", city: "Dinuba", county: "Tulare County" },
  { zip: "93654", city: "Reedley", county: "Fresno County" },
  { zip: "93631", city: "Kingsburg", county: "Fresno County" },
  { zip: "93662", city: "Selma", county: "Fresno County" },
  { zip: "93611", city: "Clovis", county: "Fresno County", sameCityAs: "93612" },
  { zip: "93619", city: "Clovis", county: "Fresno County", sameCityAs: "93612" },
  { zip: "93711", city: "Fresno", county: "Fresno County", sameCityAs: "93720" },
  { zip: "93720", city: "Fresno", county: "Fresno County" },
  { zip: "93722", city: "Fresno", county: "Fresno County", sameCityAs: "93720" },
  { zip: "93277", city: "Visalia", county: "Tulare County" },
  { zip: "93291", city: "Visalia", county: "Tulare County", sameCityAs: "93277" },
  { zip: "93292", city: "Visalia", county: "Tulare County", sameCityAs: "93277" },
  { zip: "93230", city: "Hanford", county: "Kings County" },
  { zip: "93274", city: "Tulare", county: "Tulare County" },
  { zip: "93637", city: "Madera", county: "Madera County" },
];

const BY_ZIP = new Map(FLAGSHIP_ZIPS.map((z) => [z.zip, z]));

export function flagshipZip(zip: string): FlagshipZip | undefined {
  return BY_ZIP.get(zip);
}

const LIMIT_SOURCES = {
  conformingSource: { name: "FHFA conforming loan limit values", url: "https://www.fhfa.gov/data/conforming-loan-limit" },
  fhaSource: { name: "HUD FHA mortgage limits lookup", url: "https://entp.hud.gov/idapp/html/hicostlook.cfm" },
} as const;

/**
 * Loan limits for a one-unit home in Fresno, Tulare, Kings and Madera counties, by calendar year.
 *
 * 2026
 * - Conforming: $832,750. Checked on 2026-11-19 against FHFA's 2026 county file
 *   (fullcountyloanlimitlist2026_hera-based_final_flat.csv).
 * - FHA: $541,287, the FHA "floor" (65% of the conforming limit).
 *
 * 2027 (conforming loans delivered, and FHA case numbers assigned, on or after 2027-01-01)
 * - Conforming: $855,400. Checked on 2026-12-13 against FHFA's 2027 county file
 *   (fullcountyloanlimitlist2027_hera-based_final_flat.csv), which lists all four counties at it.
 * - FHA: $556,010, the one-unit low-cost "floor" in HUD's announcement of the 2027 limits
 *   (HUD No. 26-103), read on 2026-12-13. All four counties were floor counties in 2026; that they
 *   still are follows from their conforming limit being the baseline. Confirm on HUD's lookup.
 *
 * Add the next year here when FHFA and HUD publish it (usually late November). Never show these
 * for a county that is not listed above: high-cost counties have higher limits.
 */
const LOAN_LIMITS_BY_YEAR = [
  { year: 2026, conformingOneUnit: 832_750, fhaFloorOneUnit: 541_287, checkedOn: "2026-11-19", ...LIMIT_SOURCES },
  { year: 2027, conformingOneUnit: 855_400, fhaFloorOneUnit: 556_010, checkedOn: "2026-12-13", ...LIMIT_SOURCES },
] as const;

export type LoanLimits = (typeof LOAN_LIMITS_BY_YEAR)[number];

/**
 * The limits in force on `now`, by the calendar year in California. A new year's limits start on
 * 1 January, so the pages switch on their own; past the last year listed, the last one stays up
 * under its own year label until the next is added.
 */
export function loanLimits(now: Date = new Date()): LoanLimits {
  const year = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric" }).format(now));
  let current: LoanLimits = LOAN_LIMITS_BY_YEAR[0];
  for (const limits of LOAN_LIMITS_BY_YEAR) if (limits.year <= year) current = limits;
  return current;
}

/**
 * Property tax context for the four counties. California's base rate is 1% of assessed value
 * (Proposition 13); voter-approved bonds and special assessments are added by parcel. The range is
 * an estimate for a newly purchased home, not a quote for any property.
 */
export const PROPERTY_TAX_CONTEXT = {
  baseRatePct: 1,
  typicalLowPct: 1.1,
  typicalHighPct: 1.18,
} as const;

/** CalHFA program overviews. Terms, income limits and funding change, so the copy stays general. */
export const CALHFA_PROGRAMS = {
  myHome: { name: "CalHFA MyHome Assistance Program", url: "https://www.calhfa.ca.gov/homebuyer/programs/myhome.htm" },
  dreamForAll: { name: "California Dream For All Shared Appreciation Loan", url: "https://www.calhfa.ca.gov/dream/" },
} as const;
