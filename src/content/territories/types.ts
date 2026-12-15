/** Types for the /territories pages: loan-officer guides to California's Central Valley markets. */

export const SPOKE_SLUGS = ["mlo-market-share", "county-loan-limits", "realtor-referral-networking", "zip-code-lead-economics"] as const;
export type SpokeSlug = (typeof SPOKE_SLUGS)[number];

export interface TerritoryZip {
  /** A residential delivery ZIP code with Census data in this repo. P.O. box ZIP codes are left out. */
  zip: string;
  /** Plain description of the part of town. Compass directions and well-known areas only. */
  area: string;
}

/** One-unit limits for a county in one calendar year, as read from FHFA and HUD. */
export interface CountyLimitYear {
  year: number;
  conforming: number;
  fha: number;
}

export interface CountyLimits {
  county: string;
  /** Date the figures were read from the two official sources. */
  checkedOn: string;
  years: readonly CountyLimitYear[];
}

export interface TerritoryCity {
  slug: string;
  city: string;
  stateSlug: "ca";
  stateCode: "CA";
  /** e.g. "Tulare County". */
  county: string;
  countyFips: string;
  /** Slug of the county's loan data report under /research. */
  reportSlug: string;
  zips: readonly TerritoryZip[];
  /** Nearby towns worth naming. They are not part of this city's ZIP code list. */
  nearby: readonly string[];
  /** One line for cards on the hub pages. */
  cardBlurb: string;
  /** Opening paragraph of the city page. May use {tokens} filled from the data. */
  intro: string;
  /** What is particular to lending here. Two or three paragraphs, with {tokens}. */
  local: readonly string[];
  /** Two questions only this city's page answers. */
  faq: ReadonlyArray<{ q: string; a: string }>;
}

/** Hand-written paragraphs for each guide, with {tokens} filled from the data. */
export type SpokeCopy = Record<SpokeSlug, readonly string[]>;
