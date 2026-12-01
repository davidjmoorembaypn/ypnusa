import type { LoanProgram } from "@/lib/types";

/**
 * Borrower landing pages for single ZIP codes: written for the searches home buyers actually type
 * ("FHA loans Visalia", "first time home buyer Visalia", "mortgage pre-approval Visalia") and
 * served at /zip/<zip>. A ZIP code listed here renders BorrowerZipPage and is indexable (reason
 * "borrower" in src/lib/zip-index.ts).
 *
 * DO NOT add a ZIP code with copy-and-paste text. Each entry needs its own checked local notes and
 * FAQs, because near-identical location pages are what Google treats as thin or duplicate content
 * (see the warning in src/content/zip-flagship.ts). The program sections below are shared, but each
 * page adds its own local note to every program.
 *
 * Compliance: YPN USA is not a lender. Copy never promises a rate, an approval, a closing or a
 * number of leads, and never quotes a rate. Program facts stay general and link to the agency.
 */

export type BorrowerProgramKey = "fha" | "va" | "conventional" | "first-time" | "pre-approval" | "refinance";

export interface BorrowerZipPageData {
  zip: string;
  city: string;
  stateCode: string;
  county: string;
  /** Short description of the area the ZIP code covers, used in the intro. */
  areaLabel: string;
  intro: string;
  /** 2-4 paragraphs that are true of this ZIP code or city and useful to a borrower here. */
  localNotes: Array<{ heading: string; body: string }>;
  /** One local sentence or two added to each shared program section. */
  programNotes: Record<BorrowerProgramKey, string>;
  faqs: Array<{ q: string; a: string }>;
  /** Official local sources linked on the page (checked by search on the date given). */
  sources: Array<{ name: string; url: string }>;
  sourcesCheckedOn: string;
  /** The city's main indexed ZIP code page, linked as a sibling page. */
  siblingZips?: string[];
}

export interface BorrowerProgramSection {
  key: BorrowerProgramKey;
  heading: string;
  /** Loan program the intake starts on, when the section maps to one. */
  intakeProgram?: LoanProgram;
  /** The site's own guide for the program, when there is one. */
  guideHref?: string;
  guideLabel?: string;
  body: string;
  source?: { name: string; url: string };
}

const HUD_FHA = { name: "HUD: FHA loans", url: "https://www.hud.gov/buying/loans" };
const VA_HOME_LOANS = { name: "VA home loans", url: "https://www.va.gov/housing-assistance/home-loans/" };
const CALHFA_FIRST_TIME = { name: "CalHFA homebuyer programs", url: "https://www.calhfa.ca.gov/homebuyer/programs/index.htm" };

/** The shared program sections, worded for one city. Each page appends its own local note. */
export function borrowerProgramSections(page: Pick<BorrowerZipPageData, "city" | "county" | "zip">): BorrowerProgramSection[] {
  const { city, county } = page;
  return [
    {
      key: "fha",
      heading: `FHA loans in ${city}`,
      intakeProgram: "FHA",
      guideHref: "/mortgage-loans/fha",
      guideLabel: "How FHA loans work",
      body: `FHA loans are insured by the Federal Housing Administration and are often a fit for buyers with a smaller down payment or a credit history that is still being built. HUD sets a minimum of 3.5% down for borrowers who meet its credit score rules, and every FHA loan carries mortgage insurance. The FHA loan amount is capped by county, so the ${county} limit shown below is the ceiling for a one-unit home in ${city}.`,
      source: HUD_FHA,
    },
    {
      key: "va",
      heading: `VA loans in ${city}`,
      intakeProgram: "VA",
      guideHref: "/mortgage-loans/va",
      guideLabel: "How VA loans work",
      body: `VA home loans are for eligible veterans, service members and some surviving spouses. Eligible borrowers can often buy with no down payment and no monthly mortgage insurance, though a VA funding fee may apply unless the borrower is exempt. The first step is a Certificate of Eligibility, which a loan officer can usually request for you.`,
      source: VA_HOME_LOANS,
    },
    {
      key: "conventional",
      heading: `Conventional home loans in ${city}`,
      intakeProgram: "CONVENTIONAL",
      guideHref: "/mortgage-loans/conventional",
      guideLabel: "How conventional loans work",
      body: `Conventional loans are not government insured and follow Fannie Mae and Freddie Mac rules. Some first-time buyers can put down as little as 3%, and with less than 20% down the loan carries private mortgage insurance that can usually be removed once enough equity builds. Loans above the ${county} conforming limit are jumbo loans with their own rules.`,
    },
    {
      key: "first-time",
      heading: `First-time home buyer help in ${city}`,
      intakeProgram: undefined,
      body: `First-time buyers in ${city} usually compare FHA, conventional low-down-payment loans and, for those who qualify, VA loans. California buyers can also look at CalHFA programs, which can help with a down payment or closing costs when income and other rules are met. Funding and terms change, so a loan officer should confirm what is open when you are ready to buy.`,
      source: CALHFA_FIRST_TIME,
    },
    {
      key: "pre-approval",
      heading: `Mortgage pre-approval in ${city}`,
      intakeProgram: undefined,
      body: `A pre-approval means a lender has looked at your income, assets, debts and credit and said how much it may lend, subject to conditions. Sellers and their agents in ${city} often expect a pre-approval letter with an offer. It is not a final approval or a commitment to lend: the property, the appraisal and any changes in your finances still have to check out.`,
    },
    {
      key: "refinance",
      heading: `Refinancing a home in ${city}`,
      intakeProgram: "REFI",
      guideHref: "/mortgage-loans/refi",
      guideLabel: "How refinancing works",
      body: `Homeowners refinance to change the rate or term, to drop mortgage insurance, or to take cash out of their equity. FHA and VA loans have streamlined refinance options with lighter paperwork for eligible borrowers. Whether a refinance makes sense depends on closing costs, how long you plan to stay and your current loan, so the numbers have to be run for your situation.`,
    },
  ];
}

const VISALIA_SOURCES = [
  { name: "City of Visalia", url: "https://www.visalia.city/" },
  { name: "Tulare County Assessor: homeowner information", url: "https://tularecounty.ca.gov/assessor/property-information/homeowners" },
  {
    name: "Tulare County: what are supplemental taxes?",
    url: "https://tularecounty.ca.gov/propertytax/property-tax-accounting/faqs/what-are-supplemental-taxes",
  },
  { name: "USDA property eligibility site", url: "https://eligibility.sc.egov.usda.gov" },
];

export const BORROWER_ZIP_PAGES: readonly BorrowerZipPageData[] = [
  {
    zip: "93291",
    city: "Visalia",
    stateCode: "CA",
    county: "Tulare County",
    areaLabel: "northwest Visalia and nearby unincorporated Tulare County",
    intro:
      "Buying a home, getting pre-approved or refinancing in ZIP code 93291? Answer a few questions and a licensed mortgage loan officer who serves northwest Visalia will follow up about FHA, VA, conventional and first-time buyer options.",
    localNotes: [
      {
        heading: "City or county address?",
        body: "ZIP code 93291 takes in northwest Visalia and stretches into unincorporated Tulare County. A 93291 mailing address does not always mean the home is inside Visalia city limits, and that can change which local services, fees and special assessments apply. Check the parcel with the Tulare County Assessor before you rely on an estimate.",
      },
      {
        heading: "Plan for the supplemental tax bill",
        body: "When a home changes hands in California, the county reassesses it, and Tulare County sends a supplemental property tax bill for the difference between the old and new assessed values. That bill usually is not paid through your mortgage escrow account, so set money aside for it after you close.",
      },
      {
        heading: "Homes at the edge of town",
        body: "Some properties toward the edge of 93291 sit on larger lots, and a few may use a private well or septic system. Lenders and appraisers look at those systems, and some loan programs have their own rules for them. Some addresses outside the city may also fall in USDA-eligible rural areas, which you can check on the USDA property eligibility site.",
      },
      {
        heading: "Seasonal and farm income",
        body: "Agriculture is a big part of work in Tulare County. If your income is seasonal, comes from farm work or changes through the year, lenders usually look at a two-year history to average it. Bring your last two years of W-2s or tax returns to the first conversation so the loan officer can see the full picture.",
      },
    ],
    programNotes: {
      fha: "The 2026 FHA limit for a one-unit home in Tulare County is in the local facts below. Check your target price against it early, because a loan above the limit cannot be an FHA loan.",
      va: "Veterans buying in 93291 can ask the loan officer to request the Certificate of Eligibility at the start, so it is ready before you make an offer.",
      conventional: "A conventional loan can suit 93291 buyers with stronger credit or 5% to 20% to put down who want mortgage insurance they can later remove.",
      "first-time":
        "If this is your first home in Visalia, ask the loan officer to compare an FHA loan, a low-down-payment conventional loan and any CalHFA help side by side for the same purchase price.",
      "pre-approval":
        "Have your last two pay stubs, two years of W-2s or tax returns, and two months of bank statements ready. Those are the papers most lenders ask for first.",
      refinance:
        "Homeowners in 93291 who bought with an FHA loan sometimes refinance to a conventional loan once they have enough equity, to stop paying FHA mortgage insurance.",
    },
    faqs: [
      {
        q: "Who can help me get a home loan in Visalia 93291?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93291 will follow up. YPN USA is a marketing technology platform for loan officers. It is not a lender, does not make credit decisions and does not quote rates.",
      },
      {
        q: "Can I buy a home in Visalia with an FHA loan?",
        a: "Yes, if you and the property meet FHA rules and the loan amount is within the Tulare County FHA limit. HUD requires at least 3.5% down for borrowers who meet its credit score rules, and FHA loans carry mortgage insurance.",
      },
      {
        q: "Do I need a pre-approval before I make an offer in 93291?",
        a: "It is not required by law, but many sellers and agents expect a pre-approval letter with an offer. A pre-approval is based on your income, assets, debts and credit. It is not a final approval or a commitment to lend.",
      },
      {
        q: "Why did I get a second property tax bill after buying in Visalia?",
        a: "That is usually the supplemental tax bill. Tulare County reassesses a home when it changes hands and bills the difference between the old and new assessed values. It is often not paid through the mortgage escrow account, so plan for it after closing.",
      },
    ],
    sources: VISALIA_SOURCES,
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93277"],
  },
];

const BY_ZIP = new Map(BORROWER_ZIP_PAGES.map((page) => [page.zip, page]));

export function borrowerZipPage(zip: string): BorrowerZipPageData | undefined {
  return BY_ZIP.get(zip);
}

/** Search phrases each page is written for (used for the meta keywords list). */
export function borrowerZipKeywords(page: Pick<BorrowerZipPageData, "city" | "zip" | "stateCode">): string[] {
  const { city, zip, stateCode } = page;
  return [
    `home loans ${city} ${zip}`,
    `mortgage lender ${city} ${stateCode}`,
    `FHA loans ${city}`,
    `VA loans ${city}`,
    `first time home buyer ${city}`,
    `mortgage pre-approval ${city}`,
    `refinance ${city}`,
    `mortgage ${zip}`,
  ];
}

/** The intake URL for a ZIP code: tagged with the page as lead source, so the lead routes to the ZIP code's loan officer. */
export function borrowerIntakeHref(zip: string, program?: string): string {
  const params = new URLSearchParams({ funnelSource: `zip-${zip}`, zip });
  if (program) params.set("program", program);
  return `/embed/intake?${params.toString()}`;
}
