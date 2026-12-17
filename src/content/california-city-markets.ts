/**
 * California city pages for loan officers (/loan-officers/<city>-ca), built December 2026.
 *
 * One page for each Central Valley city in CITIES. Nothing on a page is typed by hand: the ZIP
 * codes, population, home values, owner share and income come from the Census ZIP code files
 * (src/lib/geo), and the loan counts come from the city's county in the federal loan report
 * (src/content/market-report.ts). The only hand-kept facts are the city names and which county
 * each one is in.
 *
 * Which cities: Central Valley cities with at least MIN_CITY_POPULATION people across their ZIP
 * codes, in one of the eight counties the loan report covers, that do not already have a
 * loan-officer page. Visalia has its own entry in mlo-markets.ts; Clovis, Bakersfield, Modesto,
 * Stockton, Merced, Kingsburg, Tulare, Dinuba and Reedley have pages under /territories/ca. Do
 * not add any of those here: two pages for one city compete with each other in search.
 *
 * Rules for the copy, checked in california-city-markets.test.ts:
 * - Loan figures are for the county and the copy says so. Census figures are survey medians, not
 *   sale prices, and the page says so where they appear.
 * - No lead counts, rankings on Google, rates or promises. The Cerebro sentences are the same
 *   three used on the other /loan-officers pages; do not add new claims about Cerebro.
 * - No two pages may share more than 30% of their five-word runs, with each other or with the
 *   metro pages in hot-markets.ts.
 */
import {
  averageLoan,
  countyReportPeriod,
  formatCount,
  formatDollars,
  getReportCounty,
  percentChange,
  sharePercent,
  type ReportCounty,
} from "@/content/market-report";
import type { MloMarket } from "@/content/mlo-markets";
import { allZipPlaces } from "@/lib/geo/zip-geo";
import { estimateZipDemand } from "@/lib/zip-demand";
import { zipMarket } from "@/lib/zip-market";

/** The three things Cerebro is already described as doing on these pages, worded three ways. */
export const CEREBRO_LINES = [
  "Cerebro captures the borrower's goal, timeline and price range up front and routes them to you, so you spend your time on the conversations that can close.",
  "Cerebro answers borrowers on your local page at any hour, qualifies each inquiry and hands the ready ones to you with a summary of the conversation.",
  "Cerebro answers and qualifies borrowers around the clock, then flags who needs a call from you and drafts local posts for your review.",
];

export const MIN_CITY_POPULATION = 25_000;
const MAX_ZIPS_SHOWN = 6;

/** City and the slug of its county in the loan report. Alphabetical. */
const CITIES: ReadonlyArray<{ city: string; county: string }> = [
  { city: "Atwater", county: "merced-county-ca" },
  { city: "Ceres", county: "stanislaus-county-ca" },
  { city: "Delano", county: "kern-county-ca" },
  { city: "Fresno", county: "fresno-county-ca" },
  { city: "Hanford", county: "kings-county-ca" },
  { city: "Lathrop", county: "san-joaquin-county-ca" },
  { city: "Lemoore", county: "kings-county-ca" },
  { city: "Lodi", county: "san-joaquin-county-ca" },
  { city: "Los Banos", county: "merced-county-ca" },
  { city: "Madera", county: "madera-county-ca" },
  { city: "Manteca", county: "san-joaquin-county-ca" },
  { city: "Oakdale", county: "stanislaus-county-ca" },
  { city: "Patterson", county: "stanislaus-county-ca" },
  { city: "Porterville", county: "tulare-county-ca" },
  { city: "Riverbank", county: "stanislaus-county-ca" },
  { city: "Sanger", county: "fresno-county-ca" },
  { city: "Selma", county: "fresno-county-ca" },
  { city: "Tracy", county: "san-joaquin-county-ca" },
  { city: "Turlock", county: "stanislaus-county-ca" },
  { city: "Wasco", county: "kern-county-ca" },
];

/** People in the town's ZIP codes, which reach past the town limits. Never quoted as the town's own population. */
export const MIN_TOWN_POPULATION = 15_000;

/**
 * Smaller incorporated Central Valley towns, a second list with its own ranking so the pages above
 * keep their wording. Alphabetical. Left out on purpose: towns with a state or federal prison in the
 * ZIP code's Census count (Corcoran, Avenal, Coalinga, Chowchilla, Taft), unincorporated places, and
 * any county that would pass five pages.
 */
const TOWNS: ReadonlyArray<{ city: string; county: string }> = [
  { city: "Arvin", county: "kern-county-ca" },
  { city: "Kerman", county: "fresno-county-ca" },
  { city: "Lindsay", county: "tulare-county-ca" },
  { city: "Livingston", county: "merced-county-ca" },
  { city: "Parlier", county: "fresno-county-ca" },
  { city: "Ripon", county: "san-joaquin-county-ca" },
  { city: "Shafter", county: "kern-county-ca" },
];

/** One ZIP code where the Census counts residents. A figure the Census did not publish is null. */
export interface CityZipRow {
  zip: string;
  population: number;
  /** Census median value of owner-occupied homes. */
  homeValue: number | null;
  ownerSharePct: number | null;
  income: number | null;
}

/** What the "by the numbers" section of a city page shows. */
export interface CityMarketFacts {
  /** Every ZIP code of the city where the Census counts residents, most populous first. PO-box ZIP codes have none. */
  zipRows: CityZipRow[];
  population: number;
  countyName: string;
  /** The county's page in the loan report, /research/<slug>. */
  countyReportPath: string;
  year: number;
  previousYear: number;
  countyLoans: number;
  countyLoansPrev: number;
  countyChangePct: number;
  purchaseSharePct: number;
  fhaPct: number;
  vaPct: number;
  avgPurchaseLoan: number;
  /** 1 = highest Census home value among the cities on this list, comparing each city's most populous ZIP code. */
  homeValueRank: number;
  /** How many places are on this page's own list: the cities, or the smaller towns. */
  cityCount: number;
  /** True for a page on the smaller-towns list. */
  town: boolean;
}

export interface CityMarket extends MloMarket {
  county: string;
  local: CityMarketFacts;
}

const slugOf = (city: string) => `${city.toLowerCase().replace(/[^a-z]+/g, "-")}-ca`;
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};

function zipRowsFor(city: string): Array<CityZipRow & { lat: number; lon: number }> {
  return allZipPlaces()
    .filter((z) => z.state === "CA" && z.city === city)
    .flatMap((z) => {
      const population = estimateZipDemand(z.zip)?.population ?? 0;
      if (population <= 0) return [];
      const market = zipMarket(z.zip);
      return [{ zip: z.zip, population, homeValue: market?.medianHomeValue ?? null, ownerSharePct: market?.ownerSharePct ?? null, income: market?.medianHouseholdIncome ?? null, lat: z.lat, lon: z.lon }];
    })
    .sort((a, b) => b.population - a.population || a.zip.localeCompare(b.zip));
}

type Row = ReturnType<typeof zipRowsFor>[number];
/** The city's most populous ZIP code, which every page's copy is written around; it must have all three Census figures. */
type MainRow = Row & { homeValue: number; ownerSharePct: number; income: number };
interface Draft {
  city: string;
  county: ReportCounty;
  rows: Row[];
  main: MainRow;
}

function draftFor(entry: (typeof CITIES)[number], minimum: number): Draft {
  const county = getReportCounty(entry.county);
  if (!county) throw new Error(`california-city-markets: no loan report for ${entry.county}`);
  const rows = zipRowsFor(entry.city);
  const population = rows.reduce((sum, r) => sum + r.population, 0);
  if (population < minimum) throw new Error(`california-city-markets: ${entry.city} has ${population} people in its ZIP codes`);
  const main = rows[0];
  if (main.homeValue === null || main.ownerSharePct === null || main.income === null) throw new Error(`california-city-markets: no Census figures for ${entry.city}'s most populous ZIP code`);
  return { city: entry.city, county, rows, main: main as MainRow };
}

/** What a loan officer in this city mostly meets, from the county's loan mix. Decides one paragraph. */
type Mix = "va" | "fha" | "purchase" | "equity";
function mixOf(f: CityMarketFacts, cashOutAndImprovementPct: number): Mix {
  if (f.vaPct >= 12) return "va";
  if (f.fhaPct >= 22) return "fha";
  if (cashOutAndImprovementPct >= 30) return "equity";
  return "purchase";
}

/**
 * `drafts` is the page's own list, which its ranking covers. `earlier` is the list published ahead of
 * it (none for the cities): it only moves the wording on, so no two pages in a county read alike.
 */
function build(draft: Draft, position: number, drafts: Draft[], earlier: Draft[] = []): CityMarket {
  const { city, county, rows, main } = draft;
  const town = earlier.length > 0;
  const index = position + earlier.length;
  const everyone = [...earlier, ...drafts];
  const { year, previousYear, now, before } = countyReportPeriod(county);
  const population = rows.reduce((sum, r) => sum + r.population, 0);
  const byValue = [...drafts].sort((a, b) => b.main.homeValue - a.main.homeValue);
  const facts: CityMarketFacts = {
    zipRows: rows.map(({ zip, population: p, homeValue, ownerSharePct, income }) => ({ zip, population: p, homeValue, ownerSharePct, income })),
    population,
    countyName: county.name,
    countyReportPath: `/research/${county.slug}`,
    year,
    previousYear,
    countyLoans: now.total.count,
    countyLoansPrev: before.total.count,
    countyChangePct: percentChange(before.total.count, now.total.count) ?? 0,
    purchaseSharePct: sharePercent(now.purposes.purchase.count, now.total.count),
    fhaPct: sharePercent(now.loanTypes.fha.count, now.total.count),
    vaPct: sharePercent(now.loanTypes.va.count, now.total.count),
    avgPurchaseLoan: averageLoan(now.purposes.purchase),
    homeValueRank: byValue.findIndex((d) => d.city === city) + 1,
    cityCount: drafts.length,
    town,
  };
  const equityPct = sharePercent(now.purposes.cashOutRefinance.count + now.purposes.homeImprovement.count, now.total.count);
  const mix = mixOf(facts, equityPct);
  // Cities in one county share every county figure, so each gets a different sentence about them:
  // `turn` counts the county's earlier cities, shifted by county so first cities differ too.
  const counties = [...new Set(everyone.map((d) => d.county.slug))];
  const turn = everyone.slice(0, index).filter((d) => d.county.slug === county.slug).length + counties.indexOf(county.slug);

  const value = formatDollars(main.homeValue);
  const income = formatDollars(main.income);
  const people = formatCount(population);
  const zipWord = rows.length === 1 ? "one ZIP code" : `${rows.length} ZIP codes`;
  const others = everyone.filter((d) => d.county.slug === county.slug && d.city !== city).map((d) => d.city);
  const values = rows.flatMap((r) => (r.homeValue === null ? [] : [r.homeValue]));
  const low = Math.min(...values);
  const high = Math.max(...values);
  // Said on every page that quotes the rank, so nobody reads it as a citywide average.
  const basis = town ? "going by each town's most populous ZIP code" : "going by each city's most populous ZIP code";
  const onList = town ? `${facts.cityCount} smaller Central Valley towns on this list` : `${facts.cityCount} Central Valley cities on this list`;
  const mainZip = town && rows.length === 1 ? `${city}'s ZIP code` : `${city}'s most populous ZIP code`;
  const moved = `${facts.countyChangePct >= 0 ? "up" : "down"} ${Math.abs(facts.countyChangePct)}%`;
  const standing =
    facts.homeValueRank === 1
      ? `the highest of the ${onList}, ${basis}`
      : facts.homeValueRank === facts.cityCount
        ? `the lowest of the ${onList}, ${basis}`
        : `${ordinal(facts.homeValueRank)} highest of the ${onList}, ${basis}`;

  const townPlace = [
    `ZIP code ${main.zip} takes in ${city} and the country around it, ${people} people in all, and ${main.ownerSharePct}% of its households own their home. The Census median home value is ${value}, ${standing}.`,
    `${city}'s ZIP code is ${main.zip}, and ${people} people live in it, counting the area outside the town limits. The Census reports a median home value of ${value} there, ${standing}.`,
    `${people} people live in ZIP code ${main.zip}, which is ${city} plus the land around it. Homes there have a Census median value of ${value}, ${standing}.`,
    `Look up ${city} and you get ZIP code ${main.zip}, whose ${people} residents include those just outside town. Its Census median home value of ${value} is ${standing}.`,
  ][position % 4];
  const place =
    town && rows.length === 1
      ? townPlace
      : rows.length === 1
      ? [
          `${city} has just one ZIP code, ${main.zip}, home to ${people} people. The Census puts the median home value there at ${value}, ${standing}.`,
          `All of ${city} sits in ZIP code ${main.zip}, where ${people} people live and ${main.ownerSharePct}% of households own their home. Its Census median home value is ${value}, ${standing}.`,
          `ZIP code ${main.zip} covers ${city} and its ${people} residents. Homes there carry a Census median value of ${value}, which is ${standing}.`,
          `${people} people live in ${city}, and one ZIP code, ${main.zip}, takes in all of them. The median home value the Census reports for it is ${value}, ${standing}.`,
        ][index % 4]
      : [
          `${city} spreads across ${zipWord} with ${people} residents between them. Census median home values run from ${formatDollars(low)} to ${formatDollars(high)} depending on the ZIP code.`,
          `There are ${zipWord} in ${city} where people live, ${people} of them in all, and the gap between them is wide: ${formatDollars(low)} is the lowest Census median home value and ${formatDollars(high)} the highest.`,
          `${people} people live in ${city}'s ${zipWord}. The most populous, ${main.zip}, has a Census median home value of ${value}; across the city the figure ranges from ${formatDollars(low)} to ${formatDollars(high)}.`,
        ][index % 3];
  const ypn = [
    `A YPN USA territory is a single ZIP code, held by one loan officer at a time, with a local page and Cerebro answering borrowers on it.`,
    `On YPN USA a ZIP code goes to one loan officer, who gets the local page for it and Cerebro to answer borrowers day and night.`,
    `Claim one on YPN USA and no other YPN USA loan officer can hold it while you do; the local page and Cerebro come with it.`,
    `YPN USA assigns a ZIP code to one loan officer only, along with its local page and Cerebro to answer the borrowers who land there.`,
    `Whoever holds a ZIP code on YPN USA is the only YPN USA loan officer on it, and gets a local page with Cerebro answering at any hour.`,
  ][index % 5];

  const countyLine = [
    `Federal loan data is published by county, not by city. ${county.name} lenders closed ${formatCount(facts.countyLoans)} home loans in ${year}, ${moved} from ${formatCount(facts.countyLoansPrev)} in ${previousYear}.`,
    `Loan counts are reported for ${county.name} as a whole: ${formatCount(facts.countyLoans)} home loans in ${year} against ${formatCount(facts.countyLoansPrev)} the year before, ${moved}.`,
    `${city} shares its loan figures with the rest of ${county.name}${others.length ? `, ${list(others)} included` : ""}. The county closed ${formatCount(facts.countyLoans)} home loans in ${year}, ${moved} on ${previousYear}.`,
    `The federal figures cover all of ${county.name}, where ${formatCount(facts.countyLoans)} home loans closed in ${year} (${formatCount(facts.countyLoansPrev)} in ${previousYear}, so ${moved}).`,
    `No agency publishes loan counts for ${city} alone. For ${county.name}, the ${year} total was ${formatCount(facts.countyLoans)} home loans, ${moved} from the ${formatCount(facts.countyLoansPrev)} closed in ${previousYear}.`,
  ][turn % 5];
  const mixLine: Record<Mix, string[]> = {
    va: [
      `VA loans were ${facts.vaPct}% of them and FHA another ${facts.fhaPct}%, so a ${city} page that explains both programs clearly is speaking to a large part of the county's borrowers.`,
      `No other county in the Central Valley loan report has a VA share this high: ${facts.vaPct}% of the county's loans were VA, next to ${facts.fhaPct}% FHA. Expect questions about entitlement and funding fees early in the conversation.`,
    ],
    fha: [
      `FHA made up ${facts.fhaPct}% of those loans and VA ${facts.vaPct}%. With a median household income of ${income} in ${main.zip}, it pays to have a clear answer on low-down-payment options ready in ${city}.`,
      `${facts.fhaPct}% of the county's loans were FHA. In ${mainZip} the Census median household income is ${income}, so be ready for first conversations about how much down payment is really needed.`,
      `Government-backed lending is a real share of the business: FHA ${facts.fhaPct}%, VA ${facts.vaPct}%. A loan officer working ${main.zip} should expect buyers who want that explained before anything else.`,
      `About one county loan in every ${Math.round(100 / facts.fhaPct)} was FHA (${facts.fhaPct}%), with VA at ${facts.vaPct}%. A ${city} page should cover minimum-down options plainly.`,
    ],
    equity: [
      `Cash-out refinances and home improvement loans together were ${equityPct}% of the county's loans, so people who already own, ${main.ownerSharePct}% of households in ${main.zip}, are a large part of the market around ${city}.`,
      `Owners borrow against their homes here: ${equityPct}% of county loans were cash-out refinances or home improvement loans. In ${mainZip} ${main.ownerSharePct}% of households own.`,
      `${equityPct}% of the county's loans went to cash-out refinances and home improvement, not purchases. With ${main.ownerSharePct}% of ${main.zip} households owning their home, ${city} has many of those borrowers.`,
    ],
    purchase: [
      `Purchases were ${facts.purchaseSharePct}% of those loans, at an average purchase loan of ${formatDollars(facts.avgPurchaseLoan)}. In ${main.zip} the Census median household income is ${income} and ${main.ownerSharePct}% of households own.`,
      `Buyers drive this county: ${facts.purchaseSharePct}% of its loans were home purchases, averaging ${formatDollars(facts.avgPurchaseLoan)}. ${mainZip} has a median household income of ${income}.`,
      `Home purchases took ${facts.purchaseSharePct}% of the county's loans and the average purchase loan was ${formatDollars(facts.avgPurchaseLoan)}, against a Census median home value of ${value} in ${city}'s ${main.zip}.`,
      `The average purchase loan in the county was ${formatDollars(facts.avgPurchaseLoan)}, and purchases were ${facts.purchaseSharePct}% of all loans. ${main.ownerSharePct}% of households in ${main.zip} own their home.`,
      `Most of what closes in the county is a purchase (${facts.purchaseSharePct}% of loans, ${formatDollars(facts.avgPurchaseLoan)} on average). ${city}'s ${main.zip} pairs a median household income of ${income} with a ${main.ownerSharePct}% owner share.`,
    ],
  };
  const read = mixLine[mix][turn % mixLine[mix].length];

  const mean = (pick: (r: Row) => number) => Math.round((rows.reduce((sum, r) => sum + pick(r), 0) / rows.length) * 10000) / 10000;
  return {
    slug: slugOf(city),
    city,
    stateCode: "CA",
    stateName: "California",
    county: county.name,
    zipCodes: rows.slice(0, MAX_ZIPS_SHOWN).map((r) => r.zip).sort(),
    nearby: others,
    title: `${city}, CA Loan Officers: Exclusive ZIP Codes | YPN USA`,
    description: `${city}, CA has ${zipWord} where people live and a Census median home value of ${value}. One YPN USA loan officer per ZIP code, with Cerebro 24/7.`,
    cardBlurb: `${county.name}. ${rows.length === 1 ? `ZIP code ${main.zip}` : `${rows.length} ZIP codes`}, ${people} people, Census median home value ${value}.`,
    h1: `${city} loan officers: claim your ZIP code in ${county.name}`,
    intro: `${place} ${ypn}`,
    whyHere: `${countyLine} ${read} ${CEREBRO_LINES[index % CEREBRO_LINES.length]}`,
    latitude: mean((r) => r.lat),
    longitude: mean((r) => r.lon),
    local: facts,
  };
}

const CITY_DRAFTS = CITIES.map((entry) => draftFor(entry, MIN_CITY_POPULATION));
const TOWN_DRAFTS = TOWNS.map((entry) => draftFor(entry, MIN_TOWN_POPULATION));

/** The Central Valley city pages, alphabetical. */
export const CA_CITY_MARKETS: readonly CityMarket[] = CITY_DRAFTS.map((draft, index) => build(draft, index, CITY_DRAFTS));

/** The smaller Central Valley town pages, alphabetical. */
export const CA_TOWN_MARKETS: readonly CityMarket[] = TOWN_DRAFTS.map((draft, index) => build(draft, index, TOWN_DRAFTS, CITY_DRAFTS));

export const cityMarketFacts = (market: MloMarket): CityMarketFacts | undefined => (market as Partial<CityMarket>).local;

/** The words unique to one city's page, for the uniqueness check. */
export const cityMarketPageText = (market: MloMarket) => [market.h1, market.intro, market.whyHere, market.cardBlurb].join(" ");
