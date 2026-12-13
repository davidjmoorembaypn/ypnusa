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
      fha: "This year's FHA limit for a one-unit home in Tulare County is in the local facts below. Check your target price against it early, because a loan above the limit cannot be an FHA loan.",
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
  {
    zip: "93230",
    city: "Hanford",
    stateCode: "CA",
    county: "Kings County",
    areaLabel: "Hanford, the Kings County seat",
    intro:
      "Buying or refinancing a home in Hanford, ZIP code 93230? Answer a few questions and a licensed mortgage loan officer who serves Hanford will follow up about VA, FHA, conventional and first-time buyer options.",
    localNotes: [
      {
        heading: "Military moves and VA loans",
        body: "Naval Air Station Lemoore sits west of Hanford, and many military families buy in the area. If you are moving on orders, tell the loan officer your report date early: the purchase, the VA appraisal and your move have to line up. Veterans who used a VA loan before may still have entitlement left for the next home.",
      },
      {
        heading: "Older homes and FHA rules",
        body: "Hanford has many older homes near its historic downtown. FHA and VA appraisers look at a home's condition, and for homes built before 1978, peeling or chipping paint usually has to be fixed before closing. Ask for a home inspection early so repairs can be planned into the deal.",
      },
      {
        heading: "Kings County records",
        body: "Hanford is the Kings County seat. Property tax, parcel and assessment questions go to the Kings County Assessor, and the county reassesses a home when it is sold, which can bring a supplemental tax bill after you close.",
      },
    ],
    programNotes: {
      fha: "Hanford buyers using FHA should check the Kings County FHA limit in the local facts below against their price range before shopping.",
      va: "Service members at NAS Lemoore can often start the Certificate of Eligibility and a pre-approval before orders take effect, so they can shop as soon as they arrive.",
      conventional: "Dual-income military and civilian households in Hanford sometimes compare a conventional loan with a VA loan; the right choice depends on entitlement, down payment and the funding fee.",
      "first-time":
        "First-time buyers in Hanford can ask the loan officer to price the same home with FHA, a 3% down conventional loan and any CalHFA help, side by side.",
      "pre-approval":
        "If you are relocating to Hanford, a pre-approval before you arrive shows sellers you can close, even when you are buying from out of town.",
      refinance:
        "Hanford homeowners with a VA loan can ask about a VA Interest Rate Reduction Refinance Loan (IRRRL), which usually needs less paperwork than a full refinance.",
    },
    faqs: [
      {
        q: "Can I use a VA loan to buy a home in Hanford near NAS Lemoore?",
        a: "Yes, if you are eligible for VA home loan benefits and the home meets VA rules. Eligible borrowers can often buy with no down payment and no monthly mortgage insurance, and a VA funding fee may apply unless you are exempt.",
      },
      {
        q: "Will an older Hanford home pass an FHA appraisal?",
        a: "It can. FHA appraisers check that the home is safe, sound and secure. For homes built before 1978, peeling or chipping paint usually has to be repaired before closing, so an early inspection helps.",
      },
      {
        q: "Who can help me get a home loan in Hanford 93230?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93230 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "Kings County Assessor", url: "https://www.countyofkingsca.gov/departments/general-services/assessor-clerk-recorder/assessor" },
      { name: "VA home loans", url: "https://www.va.gov/housing-assistance/home-loans/" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93274",
    city: "Tulare",
    stateCode: "CA",
    county: "Tulare County",
    areaLabel: "the city of Tulare",
    intro:
      "Buying a home, getting pre-approved or refinancing in Tulare, ZIP code 93274? Answer a few questions and a licensed mortgage loan officer who serves Tulare will follow up about FHA, conventional, VA and first-time buyer options.",
    localNotes: [
      {
        heading: "Farm and dairy income",
        body: "Dairy and farming are a large part of the Tulare economy. If you own a farm or dairy business, lenders usually ask for two years of personal and business tax returns, including Schedule F, and average the income. Farm employees paid by the season are usually reviewed on a two-year history too.",
      },
      {
        heading: "New homes and community costs",
        body: "When you look at newer subdivisions in Tulare, ask whether the home has homeowners association dues or a special tax such as a community facilities district. Those costs count in the monthly payment a lender uses to qualify you.",
      },
      {
        heading: "Check the parcel, not just the ZIP code",
        body: "A 93274 address can be inside Tulare city limits or in unincorporated Tulare County. Which one changes local services and assessments, so look the parcel up with the Tulare County Assessor and the City of Tulare before you rely on an estimate.",
      },
    ],
    programNotes: {
      fha: "FHA is a common choice for Tulare buyers with a smaller down payment. Check the Tulare County FHA limit in the local facts below against the price of the home.",
      va: "Veterans buying in Tulare can ask the loan officer to request the Certificate of Eligibility first, so the VA loan is ready when you find a home.",
      conventional: "Tulare buyers with steady income and 5% or more to put down often compare a conventional loan, since its mortgage insurance can be removed later.",
      "first-time":
        "If this is your first home in Tulare, bring two years of W-2s or tax returns to the first call, especially if your hours or pay change with the season.",
      "pre-approval":
        "Self-employed farm and dairy owners should expect the pre-approval to take longer, because the lender reviews business returns as well as personal ones.",
      refinance:
        "Tulare homeowners who bought with FHA sometimes refinance to a conventional loan once they have enough equity, to stop paying FHA mortgage insurance.",
    },
    faqs: [
      {
        q: "Can I get a mortgage in Tulare if my income comes from a dairy or farm?",
        a: "Yes. Lenders usually average two years of income from your tax returns, including Schedule F for farm income, and may ask for business returns if you own the operation. Seasonal workers are usually reviewed on a two-year history.",
      },
      {
        q: "Do newer Tulare homes have extra monthly costs?",
        a: "Some do. Homes in newer subdivisions can carry homeowners association dues or a special tax such as a community facilities district. Ask for those amounts before you make an offer, because they affect how much you qualify for.",
      },
      {
        q: "Who can help me get a home loan in Tulare 93274?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93274 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Tulare", url: "https://www.tulare.ca.gov/" },
      { name: "Tulare County Assessor: homeowner information", url: "https://tularecounty.ca.gov/assessor/property-information/homeowners" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93618",
    city: "Dinuba",
    stateCode: "CA",
    county: "Tulare County",
    areaLabel: "Dinuba and the north end of Tulare County",
    intro:
      "Buying or refinancing a home in Dinuba, ZIP code 93618? Answer a few questions and a licensed mortgage loan officer who serves Dinuba will follow up about FHA, conventional, VA, USDA and first-time buyer options.",
    localNotes: [
      {
        heading: "Near the county line",
        body: "Dinuba is in Tulare County, while neighboring Reedley is in Fresno County. If you are shopping in both towns, the property tax rates, special assessments and some local programs come from different counties, so compare each home with its own county's records.",
      },
      {
        heading: "Check USDA eligibility",
        body: "USDA home loans can allow no down payment in eligible rural areas, for buyers under the program's income limits. Some homes in and around Dinuba may qualify. The USDA property eligibility site shows whether a specific address does.",
      },
      {
        heading: "A smaller market",
        body: "Dinuba has fewer homes for sale at any one time than Fresno or Visalia, so a good home can go quickly. Getting pre-approved before you start looking lets you make an offer when the right one comes up.",
      },
    ],
    programNotes: {
      fha: "Many Dinuba buyers use FHA for its lower down payment. Check the Tulare County FHA limit in the local facts below against your price range.",
      va: "Veterans buying in Dinuba can start with the Certificate of Eligibility, which the loan officer can usually request for you.",
      conventional: "If you have 5% or more to put down, ask the loan officer to compare a conventional loan, whose mortgage insurance can be removed later.",
      "first-time":
        "Dinuba first-time buyers can ask the loan officer to compare FHA, USDA if the address is eligible, a 3% down conventional loan and any CalHFA help for the same home.",
      "pre-approval":
        "With fewer listings in Dinuba, have your pre-approval letter ready before you tour homes, so you can offer the same day if you need to.",
      refinance:
        "Dinuba homeowners who bought with FHA or USDA can ask whether a refinance would lower the payment or remove mortgage insurance once there is enough equity.",
    },
    faqs: [
      {
        q: "Can I buy a home in Dinuba with no money down?",
        a: "Possibly. USDA loans can allow no down payment for eligible buyers in eligible rural areas, and VA loans can for eligible veterans and service members. Check the address on the USDA property eligibility site and ask the loan officer which programs fit you.",
      },
      {
        q: "Is Dinuba in Tulare County or Fresno County?",
        a: "Dinuba is in Tulare County. Nearby Reedley is in Fresno County, so homes a few miles apart can have different county taxes and programs.",
      },
      {
        q: "Who can help me get a home loan in Dinuba 93618?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93618 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Dinuba", url: "https://www.dinuba.org/" },
      { name: "Tulare County Assessor: homeowner information", url: "https://tularecounty.ca.gov/assessor/property-information/homeowners" },
      { name: "USDA property eligibility site", url: "https://eligibility.sc.egov.usda.gov" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93654",
    city: "Reedley",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "Reedley and the Kings River area",
    intro:
      "Buying or refinancing a home in Reedley, ZIP code 93654? Answer a few questions and a licensed mortgage loan officer who serves Reedley will follow up about FHA, conventional, VA and first-time buyer options.",
    localNotes: [
      {
        heading: "Check the flood map",
        body: "Reedley sits along the Kings River, and some properties near the river may be in a FEMA flood zone. If a home is in a special flood hazard area, lenders require flood insurance on most mortgages, which adds to the monthly cost. Look the address up on FEMA's Flood Map Service Center before you make an offer.",
      },
      {
        heading: "Homes on farmland",
        body: "Some Reedley-area homes come with orchard or vineyard acreage. Most home loans are written for the house and a typical residential lot, not for a working farm, so a property with income-producing land may need a different kind of financing. Tell the loan officer about the acreage at the start.",
      },
      {
        heading: "Fresno County, next to Tulare County",
        body: "Reedley is in Fresno County, while neighboring Dinuba is in Tulare County. If you are comparing homes in both towns, property taxes and assessments come from different counties, so check each parcel with its own county assessor.",
      },
    ],
    programNotes: {
      fha: "Reedley buyers using FHA should check the Fresno County FHA limit in the local facts below against their price range before shopping.",
      va: "Veterans buying in Reedley can have the loan officer request the Certificate of Eligibility first, so the VA loan is ready when the right home comes up.",
      conventional: "For a Reedley home that needs flood insurance, ask the loan officer to show the full monthly payment, insurance included, when comparing loan types.",
      "first-time":
        "First-time buyers in Reedley can ask the loan officer to compare FHA, a 3% down conventional loan and any CalHFA help for the same purchase price.",
      "pre-approval":
        "A pre-approval for a Reedley home is subject to the property too, so tell the loan officer early if the home has acreage, a well or a flood zone.",
      refinance:
        "Reedley homeowners can ask whether a refinance would lower the payment, shorten the term or remove mortgage insurance once there is enough equity.",
    },
    faqs: [
      {
        q: "Do I need flood insurance to buy a home in Reedley?",
        a: "Only if the home is in a FEMA special flood hazard area, which some properties near the Kings River may be. In that case lenders require flood insurance on most mortgages. Check the address on FEMA's Flood Map Service Center.",
      },
      {
        q: "Can I get a regular home loan on a Reedley home with orchard land?",
        a: "Sometimes. Most home loans finance the home and a typical lot, not a working farm. A property with income-producing acreage may need a different kind of loan, so share the details with the loan officer early.",
      },
      {
        q: "Who can help me get a home loan in Reedley 93654?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93654 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
      { name: "FEMA Flood Map Service Center", url: "https://msc.fema.gov/portal" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93637",
    city: "Madera",
    stateCode: "CA",
    county: "Madera County",
    areaLabel: "Madera, just north of Fresno",
    intro:
      "Buying or refinancing a home in Madera, ZIP code 93637? Answer a few questions and a licensed mortgage loan officer who serves Madera will follow up about FHA, conventional, VA and first-time buyer options.",
    localNotes: [
      {
        heading: "Living in Madera, working in Fresno",
        body: "Many Madera buyers commute to Fresno. Madera is in Madera County, not Fresno County, so property taxes, assessments and some local programs follow Madera County rules. Compare homes on both sides of the county line with each county's own records.",
      },
      {
        heading: "Estimate the supplemental tax",
        body: "California counties reassess a home when it is sold and send a supplemental tax bill for the difference. Madera County's Assessor has an online supplemental tax estimator, so you can budget for that bill before you close instead of after.",
      },
      {
        heading: "Manufactured homes",
        body: "If you are looking at a manufactured home in or around Madera, the loan options depend on whether the home is on a permanent foundation and sold together with the land. Ask the loan officer which programs fit the specific home before you make an offer.",
      },
    ],
    programNotes: {
      fha: "Madera buyers using FHA should check the Madera County FHA limit in the local facts below against their price range.",
      va: "Veterans buying in Madera can start with the Certificate of Eligibility, which the loan officer can usually request for you.",
      conventional: "If you have 5% or more to put down, ask the loan officer to compare a conventional loan for your Madera home, since its mortgage insurance can be removed later.",
      "first-time":
        "First-time buyers in Madera can ask the loan officer to price the same home with FHA, a 3% down conventional loan and any CalHFA help, side by side.",
      "pre-approval":
        "If you work in Fresno and buy in Madera, have your pay stubs, W-2s and bank statements ready: the pre-approval is based on your income, wherever you work.",
      refinance:
        "Madera homeowners who bought with FHA sometimes refinance to a conventional loan once they have enough equity, to stop paying FHA mortgage insurance.",
    },
    faqs: [
      {
        q: "Is Madera in Fresno County?",
        a: "No. Madera is in Madera County, just north of Fresno. Property taxes and some local programs follow Madera County rules, so check the parcel with the Madera County Assessor.",
      },
      {
        q: "How do I estimate the supplemental tax bill for a Madera home?",
        a: "Madera County's Assessor offers an online supplemental tax estimator. The bill covers the difference between the old and new assessed values after a sale and is often not paid through the mortgage escrow account.",
      },
      {
        q: "Who can help me get a home loan in Madera 93637?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93637 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Madera", url: "https://madera.gov/" },
      { name: "Madera County supplemental tax estimator", url: "https://www.maderacounty.com/government/assessor/supplemental-tax-estimator" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },  {
    zip: "93277",
    city: "Visalia",
    stateCode: "CA",
    county: "Tulare County",
    areaLabel: "south and west Visalia",
    intro:
      "Buying, getting pre-approved or refinancing in Visalia, ZIP code 93277? Answer a few questions and a licensed mortgage loan officer who serves Visalia will follow up about FHA, VA, conventional, condo and multi-unit options.",
    localNotes: [
      {
        heading: "Two- to four-unit homes",
        body: "Buying a duplex, triplex or fourplex and living in one unit? FHA and conventional loans can finance two- to four-unit homes you occupy, with higher loan limits than a single-family home. Lenders may count part of the expected rent from the other units toward your income.",
      },
      {
        heading: "Condos and townhomes",
        body: "For a condo or townhome, the loan depends on the project as well as on you. FHA requires the condo project to be FHA-approved, and lenders review the homeowners association's budget and insurance. Ask for the HOA's name early so the loan officer can check it.",
      },
      {
        heading: "Tulare County parcel records",
        body: "Before you rely on a tax estimate for a 93277 home, look the parcel up with the Tulare County Assessor. A sale triggers a reassessment, and the supplemental tax bill that follows is often not paid through escrow.",
      },
    ],
    programNotes: {
      fha: "In 93277, FHA can also finance an owner-occupied duplex to fourplex, up to the higher multi-unit limits for Tulare County.",
      va: "Veterans can use a VA loan for a two- to four-unit home in Visalia as long as they live in one of the units.",
      conventional: "Conventional loans are often the choice for a Visalia condo whose project is not FHA-approved.",
      "first-time": "First-time buyers in south Visalia comparing a condo with a single-family home can ask the loan officer to price both, HOA dues included.",
      "pre-approval": "If you plan to buy a multi-unit home, tell the loan officer before the pre-approval, because rental income and reserves change the numbers.",
      refinance: "Owners of Visalia rentals and multi-unit homes can ask what refinance options apply when they no longer live in the property.",
    },
    faqs: [
      {
        q: "Can I buy a duplex in Visalia with an FHA loan?",
        a: "Yes, if you will live in one of the units and you and the property meet FHA rules. FHA limits for two- to four-unit homes are higher than for a single-family home, and part of the expected rent may count toward your income.",
      },
      {
        q: "Can I use an FHA loan for a Visalia condo?",
        a: "Only if the condo project is FHA-approved. A loan officer can check the project, and a conventional loan may work when it is not.",
      },
      {
        q: "Who can help me get a home loan in Visalia 93277?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93277 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Visalia", url: "https://www.visalia.city/" },
      { name: "Tulare County Assessor: homeowner information", url: "https://tularecounty.ca.gov/assessor/property-information/homeowners" },
    ],
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93291"],
  },
  {
    zip: "93631",
    city: "Kingsburg",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "Kingsburg, between Fresno and Visalia",
    intro:
      "Buying, getting pre-approved or refinancing in Kingsburg, ZIP code 93631? Answer a few questions and a licensed mortgage loan officer who serves Kingsburg will follow up about FHA, conventional, VA and first-time buyer options.",
    localNotes: [
      {
        heading: "Commuting on Highway 99",
        body: "Kingsburg sits on Highway 99 between Fresno and Visalia, and many buyers commute. Lenders qualify you on your total monthly debts, including car payments, so a new vehicle loan before closing can lower what you qualify for. Hold off on new credit until the loan closes.",
      },
      {
        heading: "Get insurance quotes early",
        body: "Lenders require homeowners insurance before closing, and in California some insurers have cut back on new policies. Start getting quotes as soon as you are in contract, and ask your agent about the California FAIR Plan if regular coverage is hard to find.",
      },
      {
        heading: "Fresno County records",
        body: "Kingsburg is in Fresno County. Check the parcel's assessed value and tax details with the Fresno County Assessor, and plan for the supplemental tax bill that usually follows a purchase.",
      },
    ],
    programNotes: {
      fha: "Kingsburg buyers using FHA should check the Fresno County FHA limit in the local facts below against their price range.",
      va: "Veterans buying in Kingsburg can have the loan officer request the Certificate of Eligibility at the start.",
      conventional: "With 5% or more to put down, a conventional loan for a Kingsburg home can carry mortgage insurance that is removed later.",
      "first-time": "First-time buyers in Kingsburg should keep new credit, like a car loan, on hold until after closing.",
      "pre-approval": "Your Kingsburg pre-approval assumes your debts stay the same, so tell the loan officer before you take on any new payment.",
      refinance: "Kingsburg homeowners can ask whether a refinance would lower the payment or remove mortgage insurance once there is enough equity.",
    },
    faqs: [
      {
        q: "Will a car loan affect my mortgage in Kingsburg?",
        a: "It can. Lenders count your monthly debts when they decide how much you can borrow, so a new car payment can lower the amount. Avoid new credit until your loan closes.",
      },
      {
        q: "What if I cannot find homeowners insurance for a Kingsburg home?",
        a: "Start quotes early and ask an agent about other carriers. The California FAIR Plan is a last-resort option, and the California Department of Insurance has guidance on shopping for coverage.",
      },
      {
        q: "Who can help me get a home loan in Kingsburg 93631?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93631 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
      { name: "California Department of Insurance", url: "https://www.insurance.ca.gov/" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93662",
    city: "Selma",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "Selma, the Raisin Capital of the World",
    intro:
      "Buying, getting pre-approved or refinancing in Selma, ZIP code 93662? Answer a few questions and a licensed mortgage loan officer who serves Selma will follow up about FHA, conventional, VA and first-time buyer options.",
    localNotes: [
      {
        heading: "Buying with family",
        body: "Many Selma families buy together. FHA allows a family member who will not live in the home to be a co-borrower, which can help you qualify. Everyone on the loan is responsible for the payment, so make that decision together.",
      },
      {
        heading: "Gift money for the down payment",
        body: "Down payment money can often come as a gift from a relative. Lenders need a signed gift letter and a paper trail showing the money moving into your account, so do not deposit large amounts of cash without talking to the loan officer first.",
      },
      {
        heading: "Fresno County parcel check",
        body: "Selma is in Fresno County. Look up the parcel with the Fresno County Assessor before you rely on a tax estimate, and budget for the supplemental tax bill after closing.",
      },
    ],
    programNotes: {
      fha: "Selma buyers using FHA can add a family member who will not live in the home as a co-borrower, within FHA's rules.",
      va: "Veterans buying in Selma can start with the Certificate of Eligibility, which the loan officer can usually request for you.",
      conventional: "Conventional loans also accept gift money from family toward the down payment, with a gift letter.",
      "first-time": "First-time buyers in Selma getting help from family should talk to the loan officer before the money moves, so it is documented the right way.",
      "pre-approval": "For your Selma pre-approval, bring two months of bank statements and explain any large deposits up front.",
      refinance: "Selma homeowners who bought with a family co-borrower can ask whether a refinance could remove them once your income qualifies alone.",
    },
    faqs: [
      {
        q: "Can my parents help me buy a home in Selma?",
        a: "Yes. They can give you gift money for the down payment with a signed gift letter, or, with FHA, be a non-occupant co-borrower. Either way, talk to the loan officer before any money moves.",
      },
      {
        q: "Why does the lender ask about large deposits?",
        a: "Lenders must document where your down payment comes from. A large cash deposit without a paper trail may not count, so keep records and ask first.",
      },
      {
        q: "Who can help me get a home loan in Selma 93662?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93662 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93720",
    city: "Fresno",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "north Fresno near Woodward Park",
    intro:
      "Buying, getting pre-approved or refinancing in Fresno, ZIP code 93720? Answer a few questions and a licensed mortgage loan officer who serves Fresno will follow up about FHA, conventional, jumbo, VA and refinance options.",
    localNotes: [
      {
        heading: "Conforming or jumbo?",
        body: "Some north Fresno homes are priced near or above this year's conforming loan limit for Fresno County, shown in the local facts below. A loan above that limit is a jumbo loan, which usually needs a larger down payment and more cash reserves. Check your loan amount, not the price, against the limit.",
      },
      {
        heading: "Selling one home to buy the next",
        body: "Many 93720 buyers are moving up from a home they already own. You can make an offer that depends on selling your current home, or ask the loan officer whether you can qualify with both payments for a short time. Each choice changes how strong your offer looks.",
      },
      {
        heading: "HOA communities",
        body: "Some north Fresno neighborhoods have homeowners associations. The monthly dues count in the payment a lender uses to qualify you, so get the amount before you make an offer.",
      },
    ],
    programNotes: {
      fha: "In 93720, check the Fresno County FHA limit below early, because some north Fresno prices are above it.",
      va: "VA loans for eligible borrowers with full entitlement have no VA loan limit, which can matter for higher-priced north Fresno homes.",
      conventional: "North Fresno buyers near the conforming limit can sometimes stay under it with a slightly larger down payment and avoid a jumbo loan.",
      "first-time": "First-time buyers in north Fresno can ask the loan officer to compare FHA, a 3% down conventional loan and any CalHFA help for the same price.",
      "pre-approval": "If you are selling a home to buy in 93720, tell the loan officer, because your current mortgage counts in the pre-approval until it is paid off.",
      refinance: "North Fresno homeowners with a jumbo loan can ask whether a refinance into a conforming loan is possible once the balance drops under the limit.",
    },
    faqs: [
      {
        q: "What is the conforming loan limit in north Fresno?",
        a: "This year's conforming limit for a one-unit home in Fresno County is in the local facts on this page. A loan above it is a jumbo loan, with its own down payment and reserve rules.",
      },
      {
        q: "Can I buy in 93720 before I sell my current home?",
        a: "Possibly. You can make an offer contingent on selling, or the loan officer can check whether you qualify with both payments for a while. Each option affects your offer and your budget.",
      },
      {
        q: "Who can help me get a home loan in Fresno 93720?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93720 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Fresno", url: "https://www.fresno.gov/" },
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93612",
    city: "Clovis",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "central Clovis",
    intro:
      "Buying, getting pre-approved or refinancing in Clovis, ZIP code 93612? Answer a few questions and a licensed mortgage loan officer who serves Clovis will follow up about FHA, conventional, VA, new-construction and refinance options.",
    localNotes: [
      {
        heading: "Check the school district by address",
        body: "Many families shop in Clovis for its schools. School attendance areas follow the address, not the ZIP code, so confirm the assigned schools for the exact home with the school district before you buy.",
      },
      {
        heading: "Buying from a builder",
        body: "Builders in the Clovis area sometimes offer incentives for using their preferred lender. You are free to choose your own lender, so compare the full offer, including the rate, fees and the incentive, before you decide.",
      },
      {
        heading: "Fresno County taxes",
        body: "Clovis is in Fresno County. Check the parcel with the Fresno County Assessor, and ask whether a newer home carries special taxes or assessments, which count in your monthly payment.",
      },
    ],
    programNotes: {
      fha: "Clovis buyers using FHA should check the Fresno County FHA limit in the local facts below against their price range.",
      va: "Veterans buying new construction in Clovis can use a VA loan once the home is finished and passes the VA appraisal.",
      conventional: "Conventional loans are common for new-construction homes in Clovis, especially when buyers have 5% or more to put down.",
      "first-time": "First-time buyers in Clovis can ask the loan officer to compare a builder's incentive with an outside loan, side by side.",
      "pre-approval": "Builders in Clovis often ask for a pre-approval before you sign a purchase contract, so get yours before touring model homes.",
      refinance: "Clovis homeowners can ask whether a refinance would lower the payment or remove mortgage insurance once there is enough equity.",
    },
    faqs: [
      {
        q: "Do I have to use the builder's lender for a new home in Clovis?",
        a: "No. A builder may offer incentives for using its preferred lender, but you can choose your own. Compare the total cost of each offer before deciding.",
      },
      {
        q: "Does a Clovis ZIP code guarantee a certain school?",
        a: "No. School assignments follow the exact address. Check the home's assigned schools with the school district before you buy.",
      },
      {
        q: "Who can help me get a home loan in Clovis 93612?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93612 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Clovis", url: "https://www.clovisca.gov/" },
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
  },
  {
    zip: "93292",
    city: "Visalia",
    stateCode: "CA",
    county: "Tulare County",
    areaLabel: "northeast Visalia",
    intro:
      "Buying, getting pre-approved or refinancing in Visalia, ZIP code 93292? Answer a few questions and a licensed mortgage loan officer who serves Visalia will follow up about FHA, VA, conventional and refinance options.",
    localNotes: [
      {
        heading: "Homes with a granny flat",
        body: "California makes it easier to build accessory dwelling units (ADUs). If the home you want has a legal ADU, some conventional loans can count part of its rent toward your income. The ADU must be permitted, so ask the seller for the paperwork.",
      },
      {
        heading: "Solar panels: owned or leased?",
        body: "Many Visalia homes have solar. Owned panels usually just become part of the home, but leased panels or a solar loan come with a contract that the lender and you must review, and a solar loan recorded as a lien may need to be paid off or handled before closing. Ask the seller which kind it is early.",
      },
      {
        heading: "Check the tax bill for assessments",
        body: "Some property tax bills carry extra assessments, such as a PACE loan for energy upgrades. Most lenders require a PACE lien to be paid off before a purchase or refinance closes, so look over the current tax bill with the Tulare County records before you make an offer.",
      },
    ],
    programNotes: {
      fha: "Northeast Visalia buyers using FHA should check the Tulare County FHA limit in the local facts below against their price range.",
      va: "If a 93292 home has leased solar, the VA appraisal and loan review will look at the lease too, so share the contract early.",
      conventional: "A conventional loan may count part of the rent from a legal ADU on a 93292 home toward your income.",
      "first-time": "First-time buyers in northeast Visalia can ask the loan officer to compare FHA, a 3% down conventional loan and any CalHFA help for the same price.",
      "pre-approval": "If you plan to use ADU rent to qualify in 93292, tell the loan officer before the pre-approval so the right loan is used.",
      refinance: "93292 homeowners with a PACE assessment should know it usually has to be paid off in a refinance, which affects the cash needed or the new loan amount.",
    },
    faqs: [
      {
        q: "Can rent from an ADU help me qualify for a mortgage in Visalia?",
        a: "Sometimes. Some conventional loans can count part of the rent from a legal, permitted ADU on a single-family home. Ask the loan officer which loans allow it.",
      },
      {
        q: "Does leased solar affect buying a home in Visalia?",
        a: "It can. Leased panels or a recorded solar loan come with a contract the lender has to review, and some must be paid off or transferred before closing. Ask the seller for the paperwork early.",
      },
      {
        q: "Who can help me get a home loan in Visalia 93292?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93292 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Visalia", url: "https://www.visalia.city/" },
      { name: "Tulare County Assessor: homeowner information", url: "https://tularecounty.ca.gov/assessor/property-information/homeowners" },
    ],
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93291", "93277"],
  },
  {
    zip: "93611",
    city: "Clovis",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "north and east Clovis",
    intro:
      "Buying, getting pre-approved or refinancing in Clovis, ZIP code 93611? Answer a few questions and a licensed mortgage loan officer who serves Clovis will follow up about FHA, conventional, VA and new-construction options.",
    localNotes: [
      {
        heading: "Special taxes in newer neighborhoods",
        body: "Some newer Clovis neighborhoods are in a community facilities district, often called Mello-Roos, which adds a special tax to the property tax bill. That tax counts in the monthly payment a lender uses to qualify you, so ask the seller or builder for the amount.",
      },
      {
        heading: "Using retirement savings for a down payment",
        body: "If part of your down payment comes from a 401(k) or IRA, the lender will want statements and the loan or withdrawal paperwork. A 401(k) loan payment can count as a monthly debt, so ask the loan officer how it changes what you qualify for before you take the money out.",
      },
      {
        heading: "Fresno County parcel records",
        body: "Clovis is in Fresno County. Check the home's assessed value, special taxes and assessments with the Fresno County Assessor before you rely on an estimate.",
      },
    ],
    programNotes: {
      fha: "93611 buyers using FHA should check the Fresno County FHA limit in the local facts below against their price range.",
      va: "Veterans buying in north Clovis can use a VA loan for a newer home in a Mello-Roos district; the special tax is part of the payment the lender reviews.",
      conventional: "Many 93611 buyers compare a conventional loan, especially with 5% or more down, since its mortgage insurance can be removed later.",
      "first-time": "First-time buyers in north Clovis should ask for the special tax amount on any home they like, because it changes the monthly cost.",
      "pre-approval": "If your down payment is coming from a retirement account, bring those statements to the pre-approval so the loan officer can plan for it.",
      refinance: "North Clovis homeowners can ask whether a refinance would lower the payment or remove mortgage insurance once there is enough equity.",
    },
    faqs: [
      {
        q: "What is Mello-Roos on a Clovis home?",
        a: "It is a special tax from a community facilities district, used in some newer neighborhoods to pay for things like roads and schools. It appears on the property tax bill and counts in your monthly housing cost.",
      },
      {
        q: "Can I use my 401(k) for a down payment in Clovis?",
        a: "Often, yes, through a 401(k) loan or a withdrawal. The lender will need the paperwork, and a 401(k) loan payment may count as a debt. Ask about taxes and penalties before you withdraw.",
      },
      {
        q: "Who can help me get a home loan in Clovis 93611?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93611 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Clovis", url: "https://www.clovisca.gov/" },
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93612"],
  },
  {
    zip: "93619",
    city: "Clovis",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "east Clovis",
    intro:
      "Buying, getting pre-approved or refinancing in Clovis, ZIP code 93619? Answer a few questions and a licensed mortgage loan officer who serves Clovis will follow up about FHA, conventional, VA and new-construction options.",
    localNotes: [
      {
        heading: "Buying a home that is still being built",
        body: "East Clovis has a lot of new construction. When a home will not be finished for months, ask the loan officer about longer rate locks, and plan for the appraisal and final inspection to happen when the home is complete.",
      },
      {
        heading: "Upgrades and the appraisal",
        body: "Builder upgrades raise the price, but the appraisal may not count every dollar of them. If the appraised value comes in below the contract price, you may need to bring more cash or renegotiate, so choose upgrades with that in mind.",
      },
      {
        heading: "Plan for the supplemental tax bill",
        body: "A newly built home in Fresno County is assessed when it is finished and sold, and a supplemental tax bill often follows. It is usually not paid through escrow, so set money aside for it after closing.",
      },
    ],
    programNotes: {
      fha: "East Clovis buyers using FHA on new construction should check the Fresno County FHA limit in the local facts below against the full price, upgrades included.",
      va: "Veterans buying a new home in 93619 can use a VA loan once the home is complete and passes the VA appraisal.",
      conventional: "Conventional loans are common for new east Clovis homes; ask how long a rate lock you can get for the build timeline.",
      "first-time": "First-time buyers choosing upgrades on a new east Clovis home should keep some cash in reserve in case the appraisal comes in low.",
      "pre-approval": "Builders in east Clovis often want a pre-approval before you sign, and your finances need to stay the same until the home is done.",
      refinance: "East Clovis owners who locked a rate during construction can ask later whether a refinance would lower the payment.",
    },
    faqs: [
      {
        q: "How long can I lock my rate on a new home in east Clovis?",
        a: "It depends on the lender and the loan. Longer locks for homes under construction are often available, sometimes for a fee. Ask the loan officer to match the lock to the builder's timeline.",
      },
      {
        q: "What if a new Clovis home appraises for less than the price?",
        a: "You may need to bring more cash, ask the builder to adjust the price or upgrades, or change the loan. Choosing upgrades carefully helps keep the price in line with the appraisal.",
      },
      {
        q: "Who can help me get a home loan in Clovis 93619?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93619 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Clovis", url: "https://www.clovisca.gov/" },
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93612"],
  },
  {
    zip: "93711",
    city: "Fresno",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "northwest Fresno",
    intro:
      "Buying, getting pre-approved or refinancing in Fresno, ZIP code 93711? Answer a few questions and a licensed mortgage loan officer who serves Fresno will follow up about FHA, conventional, HELOC and refinance options.",
    localNotes: [
      {
        heading: "Established homes with pools",
        body: "Northwest Fresno has many established homes, and lots of them have pools. A pool can affect the inspection, the appraisal and your homeowners insurance cost, so get the pool inspected and insurance quotes early.",
      },
      {
        heading: "Buying from an estate or trust",
        body: "Some older homes are sold by a trust or through probate. Those sales can take longer and may need court approval, so ask your agent about the timeline and keep your pre-approval current while you wait.",
      },
      {
        heading: "Equity for remodeling",
        body: "If you already own in 93711 and want to update an older home, a home equity line of credit (HELOC) or a cash-out refinance can turn equity into cash. Each has different costs, so compare them before you start the project.",
      },
    ],
    programNotes: {
      fha: "Northwest Fresno buyers using FHA should know the appraiser checks that a pool and its equipment are safe.",
      va: "Veterans buying an older home in 93711 should expect the VA appraisal to note any repairs the home needs before closing.",
      conventional: "A conventional loan is often the choice for 93711 homes that need small cosmetic updates but are otherwise sound.",
      "first-time": "First-time buyers looking at older northwest Fresno homes should budget for repairs as well as the down payment.",
      "pre-approval": "If you are buying a probate or trust sale in 93711, ask the loan officer to keep your pre-approval current, because these sales can take longer.",
      refinance: "93711 homeowners planning a remodel can ask the loan officer to compare a HELOC with a cash-out refinance.",
    },
    faqs: [
      {
        q: "Does a pool affect buying a home in northwest Fresno?",
        a: "It can. The pool may be noted on the inspection and appraisal, and it usually raises homeowners insurance. Get it inspected and get insurance quotes early.",
      },
      {
        q: "Should I use a HELOC or a cash-out refinance to remodel my Fresno home?",
        a: "It depends on your current rate, how much you need and how fast you will repay it. A HELOC keeps your first mortgage, while a cash-out refinance replaces it. Ask the loan officer to compare both.",
      },
      {
        q: "Who can help me get a home loan in Fresno 93711?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93711 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "City of Fresno", url: "https://www.fresno.gov/" },
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93720"],
  },
  {
    zip: "93722",
    city: "Fresno",
    stateCode: "CA",
    county: "Fresno County",
    areaLabel: "west and northwest Fresno",
    intro:
      "Buying, getting pre-approved or refinancing in Fresno, ZIP code 93722? Answer a few questions and a licensed mortgage loan officer who serves Fresno will follow up about FHA, conventional, VA and first-time buyer options.",
    localNotes: [
      {
        heading: "Building credit to buy",
        body: "If you have little credit history, you may still have options. FHA lenders can sometimes use records like rent, utility and phone payments to show how you pay your bills. Start gathering 12 months of those records.",
      },
      {
        heading: "Comparing rent with owning",
        body: "When you compare your rent with buying in 93722, use the full monthly payment: principal, interest, property taxes, homeowners insurance and any mortgage insurance or HOA dues. The loan officer can show that full number for a specific price.",
      },
      {
        heading: "Fresno County records",
        body: "93722 is in Fresno County. Look up the parcel with the Fresno County Assessor for tax details before you make an offer, and budget for the supplemental tax bill after closing.",
      },
    ],
    programNotes: {
      fha: "West Fresno first-time buyers with a short credit history can ask whether FHA could use rent and utility records.",
      va: "Veterans buying in 93722 can have the loan officer request the Certificate of Eligibility first.",
      conventional: "Buyers in 93722 with steady credit and 3% to 5% down can ask the loan officer to compare a conventional loan with FHA.",
      "first-time": "First-time buyers in west Fresno should compare the full monthly payment with their rent, not just the principal and interest.",
      "pre-approval": "Bring 12 months of rent records to your 93722 pre-approval if your credit history is short.",
      refinance: "93722 homeowners who bought with FHA sometimes refinance to a conventional loan once they have enough equity, to stop paying FHA mortgage insurance.",
    },
    faqs: [
      {
        q: "Can I buy a home in Fresno with no credit score?",
        a: "Sometimes. Some FHA lenders can use nontraditional credit, such as 12 months of rent, utility and phone payments. Ask the loan officer what records you need.",
      },
      {
        q: "How do I compare my rent with a mortgage payment in Fresno?",
        a: "Compare your rent with the full monthly payment: principal, interest, property taxes, homeowners insurance and any mortgage insurance or HOA dues. A loan officer can show that number for a specific price.",
      },
      {
        q: "Who can help me get a home loan in Fresno 93722?",
        a: "Start the short form on this page and a licensed mortgage loan officer who serves ZIP code 93722 will follow up. YPN USA is not a lender, does not make credit decisions and does not quote rates.",
      },
    ],
    sources: [
      { name: "Fresno County Assessor", url: "https://www.fresnocountyca.gov/Departments/Assessor" },
    ],
    sourcesCheckedOn: "2026-12-01",
    siblingZips: ["93720"],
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
