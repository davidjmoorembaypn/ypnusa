/**
 * Free tools directory for mortgage loan officers (/tools/loan-officers).
 *
 * "Official" entries are run by a government agency, a regulator's system or Google, are free to use,
 * and were each looked up on CHECKED_ON. Nobody pays to be listed and none of these links earns a
 * commission. Before adding one: open it, confirm it is free, and say what it does in plain words.
 */
export const MLO_TOOLS_PATH = "/tools/loan-officers";
export const MLO_TOOLS_EMBED_PATH = "/embed/loan-officer-tools";
export const MLO_TOOLS_CHECKED_ON = "2026-12-26";

export interface MloTool {
  name: string;
  href: string;
  /** Who runs it. */
  by: string;
  description: string;
}
export interface MloToolGroup {
  id: string;
  heading: string;
  intro: string;
  tools: readonly MloTool[];
}

const YPN = "YPN USA";

export const YPN_TOOLS: MloToolGroup = {
  id: "ypn-usa-tools",
  heading: "Free tools from YPN USA",
  intro: "No credit card. They give estimates to plan with, not a promise of leads, loans or results.",
  tools: [
    { name: "ZIP Code Demand Check", href: "/check-zip", by: YPN, description: "See an estimate of local housing activity and whether your ZIP code is open within YPN USA." },
    { name: "Loan Officer Income Calculator", href: "/tools/loan-officer-income-calculator", by: YPN, description: "Use your commission and close rate to work out how many loans and leads your income goal takes." },
    { name: "Marketing ROI Calculator", href: "/roi", by: YPN, description: "Enter your average loan size and compensation to see how many extra loans would cover a marketing plan." },
    { name: "Google Business Profile Optimizer", href: "/tools/gbp-optimizer", by: YPN, description: "Draft your profile description and Google Posts, and see which local SEO improvements to make first." },
    { name: "Website SEO Checker", href: "/tools/website-seo-check", by: YPN, description: "Check a page of your own website for common search problems." },
    { name: "Social Media Marketing Writer", href: "/tools/social-writer", by: YPN, description: "Get a first draft of a social post for your market, to edit and have reviewed before you post it." },
    { name: "Embeddable Calculators and Widgets", href: "/embed", by: YPN, description: "Put a payment calculator with your name and NMLS number, or a market data widget, on your own site." },
    { name: "Metro Denial Rate Lookup", href: "/research/mortgage-denial-rates", by: YPN, description: "Home purchase denial rates in 100 metro areas, from public HMDA data." },
    { name: "Central Valley Housing Monitor", href: "/research/central-valley-housing-monitor", by: YPN, description: "New homes authorized and unemployment in eight California counties, updated monthly." },
    { name: "Rate Sheet and Lock Desk Directory", href: "/rate-sheets", by: YPN, description: "Where to find lender rate sheets and lock desks, by loan type. Sources only, no rate quotes." },
  ],
};

export const OFFICIAL_TOOL_GROUPS: readonly MloToolGroup[] = [
  {
    id: "loan-limits-and-eligibility",
    heading: "Loan limits and property eligibility",
    intro: "Check these before you tell a borrower or an agent that a property fits a program.",
    tools: [
      { name: "Conforming Loan Limits", href: "https://www.fhfa.gov/data/conforming-loan-limit", by: "FHFA", description: "The conforming limit for every county, by year, with a map and downloads." },
      { name: "FHA Mortgage Limits", href: "https://entp.hud.gov/idapp/fhagov/hicostlook.cfm", by: "HUD", description: "FHA limits by county or metro area. The same search shows HECM and Fannie/Freddie limits." },
      { name: "FHA Condominium Search", href: "https://entp.hud.gov/idapp/html/condlook.cfm", by: "HUD", description: "Find out whether a condo project is FHA approved, expired or rejected." },
      { name: "VA Condo Report", href: "https://lgy.va.gov/lgyhub/condo-report", by: "VA", description: "Look up condo projects in the VA Loan Guaranty system." },
      { name: "USDA Property and Income Eligibility", href: "https://eligibility.sc.egov.usda.gov/eligibility/welcomeAction.do?pageAction=assessmentType", by: "USDA", description: "Check an address against the rural eligibility map, and see income limits." },
      { name: "Flood Map Service Center", href: "https://msc.fema.gov/", by: "FEMA", description: "Official flood maps by address." },
    ],
  },
  {
    id: "licensing-and-compliance",
    heading: "Licensing and compliance",
    intro: "Free lookups. They do not replace your company's compliance review.",
    tools: [
      { name: "NMLS Consumer Access", href: "https://www.nmlsconsumeraccess.org/", by: "NMLS", description: "Public license records for companies and loan officers. Check that your own record is current." },
      { name: "National Do Not Call Registry for Businesses", href: "https://telemarketing.donotcall.gov/", by: "FTC", description: "Where sellers and telemarketers get the registry. The first five area codes are free." },
      { name: "Loan Estimate Explainer", href: "https://www.consumerfinance.gov/owning-a-home/loan-estimate/", by: "CFPB", description: "A line-by-line guide to the Loan Estimate that you can share with a borrower." },
      { name: "Geocoding System", href: "https://geomap.ffiec.gov/", by: "FFIEC", description: "Find the census tract, county code and metro code for an address." },
    ],
  },
  {
    id: "market-data",
    heading: "Market data",
    intro: "Public numbers you can quote, as long as you name the source and the year.",
    tools: [
      { name: "HMDA Data Browser", href: "https://ffiec.cfpb.gov/data-browser/", by: "CFPB and FFIEC", description: "Home loan applications and originations by county, metro area, loan type and lender." },
      { name: "Building Permits Survey", href: "https://www.census.gov/construction/bps/", by: "Census Bureau", description: "New homes authorized each month, down to county and city level." },
      { name: "QuickFacts", href: "https://www.census.gov/quickfacts/", by: "Census Bureau", description: "Population, housing and income for every county, and for cities and towns of 5,000 people or more." },
    ],
  },
  {
    id: "website-and-search",
    heading: "Your website and Google",
    intro: "Free with a Google account.",
    tools: [
      { name: "Search Console", href: "https://search.google.com/search-console/about", by: "Google", description: "See which searches show your site, and get told when Google finds a problem." },
      { name: "Rich Results Test", href: "https://search.google.com/test/rich-results", by: "Google", description: "Check whether a page's structured data can earn an enhanced search result." },
    ],
  },
];

export const ALL_MLO_TOOLS: readonly MloTool[] = [...YPN_TOOLS.tools, ...OFFICIAL_TOOL_GROUPS.flatMap((g) => g.tools)];
