/**
 * Builds the /territories pages from the data in src/content/territories and the public data
 * already in this repo. Server-only (the Census tables are large).
 *
 * Every figure a page shows is looked up here, never typed into copy:
 * - county loans: HMDA, via src/content/market-report.ts (2024 against 2023)
 * - home values, owner occupancy, population: Census ACS 2019-2023, via src/lib/zip-market.ts and
 *   src/lib/zip-demand.ts. These are survey medians, not sale prices, and pages say so.
 * - loan limits: COUNTY_LIMITS (FHFA and HUD)
 * - plan prices: src/lib/pricing.ts
 *
 * What these pages must never state: that a ZIP code is open (the ledger decides, live), a lead
 * count, a search volume, a rate, or that a free account holds a ZIP code.
 */
import { averageLoan, getReportCounty, HMDA_SOURCE_URL, LATEST_YEAR, PREVIOUS_YEAR, sharePercent, type CountyYear } from "@/content/market-report";
import { jaccard, shingles, UNIQUENESS_THRESHOLD } from "@/content/metro-areas";
import { CA_CENTRAL_VALLEY, CA_STATE, COUNTY_LIMITS, LIMIT_SOURCES } from "@/content/territories/ca-central-valley";
import { SPOKE_HEADINGS } from "@/content/territories/ca-central-valley-spoke-headings";
import { SPOKE_COPY } from "@/content/territories/ca-central-valley-spokes";
import { SPOKE_COPY_MORE } from "@/content/territories/ca-central-valley-spokes-more";
import { SPOKE_SLUGS, type CountyLimitYear, type SpokeSlug, type TerritoryCity } from "@/content/territories/types";
import { MONEY_BACK_DAYS, PUBLIC_PRICING_TIERS, TRIAL_DAYS } from "@/lib/pricing";
import { estimateZipDemand } from "@/lib/zip-demand";
import { MARKET_LABEL, MARKET_SOURCE, zipMarket } from "@/lib/zip-market";

export { CA_CENTRAL_VALLEY, CA_STATE, LIMIT_SOURCES, SPOKE_SLUGS, UNIQUENESS_THRESHOLD };

export const getCity = (slug: string): TerritoryCity | undefined => CA_CENTRAL_VALLEY.find((city) => city.slug === slug);
export type { SpokeSlug, TerritoryCity };

export const TERRITORIES_PATH = "/territories";
export const statePath = () => `${TERRITORIES_PATH}/${CA_STATE.slug}`;
export const cityPath = (city: Pick<TerritoryCity, "slug">) => `${statePath()}/${city.slug}`;
export const spokePath = (city: Pick<TerritoryCity, "slug">, spoke: SpokeSlug) => `${cityPath(city)}/${spoke}`;
/** Where a ZIP code button sends a loan officer: the live check, with the ZIP code filled in. */
export const claimHref = (zip: string, citySlug: string) => `/claim-territory?${new URLSearchParams({ zip, city: citySlug })}`;
export const pricingHref = (zip: string, citySlug: string) => `/pricing?${new URLSearchParams({ zip, city: citySlug })}`;

/** Example commission used in the break-even arithmetic. Always shown beside the result. */
export const EXAMPLE_COMMISSION_PCT = 1;
export const DATA_NOTES = {
  values: MARKET_LABEL,
  valuesSource: MARKET_SOURCE,
  loans: `Closed home loans for the whole county in ${LATEST_YEAR} and ${PREVIOUS_YEAR}, from federal HMDA data. County totals, not city totals, and not a count of leads.`,
  loansSourceUrl: HMDA_SOURCE_URL,
  roi: `Break-even arithmetic on stated inputs, using an example commission of ${EXAMPLE_COMMISSION_PCT}% of the loan amount. Your commission differs. It is not a forecast of loans, leads or income.`,
} as const;

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const roundTo = (n: number, step: number) => Math.round(n / step) * step;
const pctChange = (before: number, after: number) => Math.round(((after - before) / before) * 100);

export interface ZipFacts {
  zip: string;
  area: string;
  medianHomeValue: number;
  ownerSharePct: number;
  medianHouseholdIncome: number;
  population: number;
}

export interface CityFacts {
  city: TerritoryCity;
  zips: ZipFacts[];
  /** Listed ZIP code with the highest and the lowest Census median home value. */
  topZip: ZipFacts;
  lowZip: ZipFacts;
  now: CountyYear;
  prev: CountyYear;
  limits: CountyLimitYear;
  limitsCheckedOn: string;
  plans: Array<{ name: string; price: string; monthly: number; annual: number; loansToCover: number; zipCapacityLabel: string }>;
  grossPerLoan: number;
}

/** The limits in force on `now`, by calendar year in California; the last year listed after that. */
function limitsFor(fips: string, now: Date): { limits: CountyLimitYear; checkedOn: string } {
  const county = COUNTY_LIMITS[fips];
  if (!county) throw new Error(`No loan limits recorded for county ${fips}`);
  const year = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric" }).format(now));
  let current = county.years[0];
  for (const entry of county.years) if (entry.year <= year) current = entry;
  return { limits: current, checkedOn: county.checkedOn };
}

const factsCache = new Map<string, CityFacts>();

export function cityFacts(city: TerritoryCity, now: Date = new Date()): CityFacts {
  const { limits, checkedOn } = limitsFor(city.countyFips, now);
  const key = `${city.slug}:${limits.year}`;
  const cached = factsCache.get(key);
  if (cached) return cached;

  const zips = city.zips.map(({ zip, area }): ZipFacts => {
    const market = zipMarket(zip);
    const population = estimateZipDemand(zip)?.population;
    if (!market || market.medianHomeValue == null || market.ownerSharePct == null || market.medianHouseholdIncome == null || !population) {
      throw new Error(`ZIP code ${zip} (${city.city}) has no Census data here; list only ZIP codes that do`);
    }
    return { zip, area, medianHomeValue: market.medianHomeValue, ownerSharePct: market.ownerSharePct, medianHouseholdIncome: market.medianHouseholdIncome, population };
  });
  const byValue = [...zips].sort((a, b) => b.medianHomeValue - a.medianHomeValue);

  const county = getReportCounty(city.reportSlug);
  if (!county) throw new Error(`No county loan report for ${city.reportSlug}`);
  const current = county.years[LATEST_YEAR];
  const grossPerLoan = roundTo((averageLoan(current.purposes.purchase) * EXAMPLE_COMMISSION_PCT) / 100, 10);
  const plans = PUBLIC_PRICING_TIERS.filter((tier) => tier.priceMonthlyCents > 0).map((tier) => {
    const monthly = Number(tier.price.replace(/[^0-9.]/g, ""));
    return { name: tier.name, price: tier.price, monthly, annual: monthly * 12, loansToCover: Math.ceil((monthly * 12) / grossPerLoan), zipCapacityLabel: tier.zipCapacityLabel };
  });

  const facts: CityFacts = {
    city,
    zips,
    topZip: byValue[0],
    lowZip: byValue[byValue.length - 1],
    now: current,
    prev: county.years[PREVIOUS_YEAR],
    limits,
    limitsCheckedOn: checkedOn,
    plans,
    grossPerLoan,
  };
  factsCache.set(key, facts);
  return facts;
}

/** Values for the {tokens} in hand-written copy. */
export function tokens(facts: CityFacts): Record<string, string> {
  const { city, now, prev, limits, topZip, lowZip, plans } = facts;
  const total = now.total.count;
  const [first, second, third] = plans;
  return {
    city: city.city,
    county: city.county,
    total24: num(total),
    total23: num(prev.total.count),
    totalChange: `${pctChange(prev.total.count, total)}%`,
    purchase24: num(now.purposes.purchase.count),
    purchase23: num(prev.purposes.purchase.count),
    purchaseChange: `${pctChange(prev.purposes.purchase.count, now.purposes.purchase.count)}%`,
    purchaseAvg: usd(averageLoan(now.purposes.purchase)),
    avgLoan: usd(averageLoan(now.total)),
    convPct: String(sharePercent(now.loanTypes.conventional.count, total)),
    fhaPct: String(sharePercent(now.loanTypes.fha.count, total)),
    vaPct: String(sharePercent(now.loanTypes.va.count, total)),
    fhaCount: num(now.loanTypes.fha.count),
    vaCount: num(now.loanTypes.va.count),
    usdaCount: num(now.loanTypes.usda.count),
    fhaAvg: usd(averageLoan(now.loanTypes.fha)),
    vaAvg: usd(averageLoan(now.loanTypes.va)),
    refi24: num(now.purposes.refinance.count),
    cashout24: num(now.purposes.cashOutRefinance.count),
    homeImp24: num(now.purposes.homeImprovement.count),
    homeImpPct: String(sharePercent(now.purposes.homeImprovement.count, total)),
    limitYear: String(limits.year),
    confLimit: usd(limits.conforming),
    fhaLimit: usd(limits.fha),
    fhaHeadroomTop: usd(roundTo(limits.fha - topZip.medianHomeValue, 1000)),
    zipPop: num(facts.zips.reduce((sum, zip) => sum + zip.population, 0)),
    topZip: topZip.zip,
    topZipValue: usd(topZip.medianHomeValue),
    topZipOwner: String(topZip.ownerSharePct),
    topZipPop: num(topZip.population),
    lowZip: lowZip.zip,
    lowZipValue: usd(lowZip.medianHomeValue),
    lowZipOwner: String(lowZip.ownerSharePct),
    grossPerLoan: usd(facts.grossPerLoan),
    pricePro: first.price,
    priceGrowth: second.price,
    priceExclusive: third.price,
    annualPro: usd(first.annual),
    annualGrowth: usd(second.annual),
    annualExclusive: usd(third.annual),
    loansPro: String(first.loansToCover),
    loansGrowth: String(second.loansToCover),
    loansExclusive: String(third.loansToCover),
    trialDays: String(TRIAL_DAYS),
    moneyBackDays: String(MONEY_BACK_DAYS),
  };
}

/** Replaces {tokens}. Throws on an unknown one so a typo can never reach a page. */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`Unknown token {${name}}`);
    return value;
  });
}

// --- City pages ----------------------------------------------------------------------------------

export interface CityPage {
  facts: CityFacts;
  path: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  local: string[];
  kpis: Array<{ label: string; value: string; note: string }>;
  faq: Array<{ q: string; a: string }>;
}

const TITLE_SUFFIX = " | YPN USA";
const TITLE_MAX = 60;

/** "Fresno CA Loan Officer Territories by ZIP Code", or without "CA" when " | YPN USA" would not fit. */
export function territoryTitle(cityName: string): string {
  const full = `${cityName} CA Loan Officer Territories by ZIP Code`;
  return full.length + TITLE_SUFFIX.length <= TITLE_MAX ? full : `${cityName} Loan Officer Territories by ZIP Code`;
}

export function cityPage(city: TerritoryCity, now: Date = new Date()): CityPage {
  const facts = cityFacts(city, now);
  const t = tokens(facts);
  const place = `${city.city}, ${city.stateCode}`;
  const paid = facts.plans.map((plan) => `${plan.name} ${plan.price}`).join(", ");
  return {
    facts,
    path: cityPath(city),
    // The site adds " | YPN USA" only when the whole title fits in 60 characters, so a long city name drops "CA" to keep the suffix.
    title: territoryTitle(city.city),
    description: fill(`${city.city} loan officers: {county} closed {total24} home loans in 2024. See loan types, limits and home values by ZIP code, and check yours.`, t),
    h1: `${place} loan officer territories: one loan officer per ZIP code`,
    intro: fill(city.intro, t),
    local: city.local.map((paragraph) => fill(paragraph, t)),
    kpis: [
      { label: "Median home value", value: t.topZipValue, note: facts.zips.length > 1 ? `ZIP code ${t.topZip}, the highest listed (Census)` : `ZIP code ${t.topZip} (Census)` },
      { label: "Average purchase loan", value: t.purchaseAvg, note: `${city.county}, ${LATEST_YEAR}` },
      { label: `${t.limitYear} conforming limit`, value: t.confLimit, note: `FHA ${t.fhaLimit}, one unit` },
      { label: "Home loans closed", value: t.total24, note: `${city.county}, ${LATEST_YEAR}` },
    ],
    faq: [
      ...city.faq,
      {
        q: `How does a ZIP code lock work in ${place}?`,
        a: `One YPN USA loan officer can hold a ZIP code at a time, and exclusivity applies within YPN USA. A ZIP code locks at the first payment on a paid plan (${paid} a month). Checking a ZIP code is free and does not reserve it, and a free account does not hold one.`,
      },
      {
        q: "What does Cerebro do, and what does it never do?",
        a: "Cerebro is YPN USA's AI assistant. It answers borrower questions on your page at any hour, asks about goal, timeline and price range with consent, and hands you the conversation with a summary. It never quotes or locks a rate, never makes a credit decision and never gives legal or tax advice.",
      },
      {
        q: "Where do the numbers on this page come from?",
        a: `Loan counts and loan types are ${LATEST_YEAR} federal HMDA data for ${city.county}. Home values, incomes and owner occupancy are Census survey medians for 2019 to 2023 by ZIP code, not current sale prices. Loan limits are from FHFA and HUD. None of it is a lead count or a forecast.`,
      },
    ],
  };
}

// --- Guides (spokes) -----------------------------------------------------------------------------

export interface SpokeTable {
  caption: string;
  head: string[];
  rows: string[][];
  note: string;
}

export interface SpokePage {
  city: TerritoryCity;
  spoke: SpokeSlug;
  path: string;
  title: string;
  description: string;
  h1: string;
  cardTitle: string;
  takeaways: string[];
  sections: Array<{ heading: string; paragraphs: string[] }>;
  table: SpokeTable;
  steps: Array<{ title: string; text: string }>;
  /** Where the figures come from and what they are not, in the article itself. */
  method: string;
  /** The closing call to action, written for this city. */
  cta: { heading: string; text: string };
  readMinutes: number;
  words: number;
}

const zipRows = (facts: CityFacts) => facts.zips.map((zip) => [zip.zip, zip.area, usd(zip.medianHomeValue), `${zip.ownerSharePct}%`]);

/** What Cerebro does today, told for each guide's subject. Nothing here is a future feature. */
const CEREBRO_STEPS: Record<SpokeSlug, Array<[string, string]>> = {
  "mlo-market-share": [
    ["A borrower asks", "Someone in your ZIP code asks a question on your YPN USA page, at any hour."],
    ["Cerebro answers and qualifies", "It replies in plain language and asks about goal, timeline and price range, with consent to be contacted."],
    ["You get a summary", "The conversation reaches you with the key facts, and only you. It is not sent to another lender."],
    ["You follow up", "Your dashboard shows who reached out, what they asked and who needs a call today. Cerebro drafts; it does not send texts."],
  ],
  "county-loan-limits": [
    ["A borrower asks about loan size", "They want to know whether FHA or a conventional loan can cover the home they are looking at."],
    ["Cerebro gives general information", "It explains how limits work in plain language and collects goal, timeline and price range."],
    ["It stops where licensing starts", "It never quotes a rate, never says a borrower qualifies and never makes a credit decision."],
    ["You take the call", "You get a summary and give the answer only a licensed loan officer can: what this borrower can do."],
  ],
  "realtor-referral-networking": [
    ["An agent's buyer writes in", "After a showing, a buyer asks a financing question on your YPN USA page."],
    ["Cerebro answers that night", "It replies, asks about goal, timeline and price range, and gets consent to be contacted."],
    ["You call with context", "You see a summary before you dial, so the first call is about their situation."],
    ["The agent hears from the buyer", "Agents notice a lender whose buyers were answered quickly. No payment for referrals is involved."],
  ],
  "zip-code-lead-economics": [
    ["Check the ZIP code", "Checking is free and does not reserve anything."],
    ["Choose a paid plan", "The ZIP code locks to you at the first payment. A free account does not hold one."],
    ["Cerebro works the inquiries", "It answers borrowers from YPN USA pages for your ZIP code at any hour and hands you a summary."],
    ["Measure it yourself", "Count your own closings from the territory against the plan cost, using your real commission."],
  ],
};

const CLOSING_HEADINGS: Record<SpokeSlug, string> = {
  "mlo-market-share": "Putting the numbers to work",
  "county-loan-limits": "Questions borrowers ask",
  "realtor-referral-networking": "A first month, step by step",
  "zip-code-lead-economics": "Before you commit",
};

function spokeFrame(spoke: SpokeSlug, facts: CityFacts, t: Record<string, string>) {
  const { city } = facts;
  const many = facts.zips.length > 1;
  switch (spoke) {
    case "mlo-market-share":
      return {
        title: `${city.city} CA Mortgage Loan Volume for Loan Officers`,
        cardTitle: "Loan volume and market share",
        h1: `Mortgage loan volume and market share in ${city.city}, CA`,
        description: fill(`{county} closed {total24} home loans in 2024, {fhaPct}% of them FHA. What ${city.city} loan officers can and cannot measure about market share.`, t),
        takeaways: [
          fill("{county} closed {total24} home loans in 2024, against {total23} in 2023.", t),
          fill("Conventional loans were {convPct}% of the total, FHA {fhaPct}% and VA {vaPct}%.", t),
          "Federal data counts closed loans by county. It does not count leads or name loan officers.",
        ],
        table: {
          caption: fill(`{county} home loans closed in ${LATEST_YEAR}`, t),
          head: ["Measure", "Count", "Average loan"],
          rows: [
            ["All home loans", t.total24, t.avgLoan],
            ["Home purchase", t.purchase24, t.purchaseAvg],
            ["FHA", t.fhaCount, t.fhaAvg],
            ["VA", t.vaCount, t.vaAvg],
            ["Cash-out refinance", t.cashout24, ""],
            ["Home improvement", t.homeImp24, ""],
          ],
          note: DATA_NOTES.loans,
        },
      };
    case "county-loan-limits":
      return {
        title: `${city.county} Loan Limits for ${city.city} MLOs`,
        cardTitle: "County loan limits",
        h1: `${city.county} conforming and FHA loan limits for ${city.city} loan officers`,
        description: fill(`{limitYear} one-unit limits in {county}: {confLimit} conforming, {fhaLimit} FHA. How they compare with ${city.city} home values by ZIP code.`, t),
        takeaways: [
          fill("For {limitYear}, the one-unit conforming limit in {county} is {confLimit} and the FHA limit is {fhaLimit}.", t),
          fill("The Census median home value in ZIP code {topZip} is {topZipValue}.", t),
          "Limits change each January. Conforming limits go by delivery date and FHA limits by case-number date.",
        ],
        table: {
          caption: `${city.city} home values against the ${t.limitYear} FHA limit of ${t.fhaLimit}`,
          head: ["ZIP code", "Area", "Median home value", "Compared with the FHA limit"],
          rows: facts.zips.map((zip) => {
            const gap = facts.limits.fha - zip.medianHomeValue;
            return [zip.zip, zip.area, usd(zip.medianHomeValue), gap >= 0 ? `${usd(roundTo(gap, 1000))} under` : `${usd(roundTo(-gap, 1000))} over`];
          }),
          note: `${DATA_NOTES.values} Limits read from FHFA and HUD on ${facts.limitsCheckedOn}.`,
        },
      };
    case "realtor-referral-networking":
      return {
        title: `Realtor Referrals for ${city.city} Loan Officers`,
        cardTitle: "Realtor referrals",
        h1: `How ${city.city} loan officers earn Realtor referrals, and where Cerebro helps`,
        description: `How ${city.city}, CA loan officers earn agent referrals with fast answers and a free calculator for partner sites, inside RESPA Section 8.`,
        takeaways: [
          `Agents in ${city.city} send buyers to the lender who answers quickly and closes on time.`,
          "Cerebro answers a buyer's questions at any hour and hands you a summary. It never quotes a rate.",
          "RESPA Section 8 bars anything of value in exchange for a referral. Ask compliance before any shared marketing.",
        ],
        table: {
          caption: `${city.city} ZIP code${many ? "s" : ""} an agent may be working`,
          head: ["ZIP code", "Area", "Median home value", "Owner-occupied"],
          rows: zipRows(facts),
          note: DATA_NOTES.values,
        },
      };
    case "zip-code-lead-economics":
      return {
        title: `ZIP Code Territory ROI for ${city.city} Loan Officers`,
        cardTitle: "Territory cost and break-even",
        h1: `Exclusive ZIP code territory costs and break-even for ${city.city} loan officers`,
        description: fill(`Break-even math for a ${city.city} ZIP code territory: plans from {pricePro} a month against a {purchaseAvg} average purchase loan in {county}.`, t),
        takeaways: [
          fill("The average purchase loan in {county} in 2024 was {purchaseAvg}.", t),
          fill("At an example commission of 1% of the loan, that is about {grossPerLoan} gross per closing.", t),
          "A ZIP code locks at the first payment on a paid plan. A free account does not hold one.",
        ],
        table: {
          caption: `Break-even for a ${city.city} territory, by plan`,
          head: ["Plan", "Per month", "Per year", `Average closings to cover a year (at ${t.grossPerLoan} each)`],
          rows: facts.plans.map((plan) => [plan.name, plan.price, usd(plan.annual), String(plan.loansToCover)]),
          note: DATA_NOTES.roi,
        },
      };
  }
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function spokePage(city: TerritoryCity, spoke: SpokeSlug, now: Date = new Date()): SpokePage {
  const facts = cityFacts(city, now);
  const t = tokens(facts);
  const copy = SPOKE_COPY[city.slug]?.[spoke];
  const closing = SPOKE_COPY_MORE[city.slug]?.[spoke];
  const headings = SPOKE_HEADINGS[city.slug]?.[spoke];
  if (!copy || !closing || !headings || headings.length !== copy.length) throw new Error(`No copy, or headings that do not match it, for ${city.slug}/${spoke}`);
  const frame = spokeFrame(spoke, facts, t);
  const sections = [
    ...copy.map((paragraph, index) => ({ heading: fill(headings[index], t), paragraphs: [fill(paragraph, t)] })),
    { heading: CLOSING_HEADINGS[spoke], paragraphs: closing.map((paragraph) => fill(paragraph, t)) },
  ];
  const steps = CEREBRO_STEPS[spoke].map(([title, text]) => ({ title, text }));
  const page = {
    city,
    spoke,
    path: spokePath(city, spoke),
    title: frame.title,
    description: frame.description,
    h1: frame.h1,
    cardTitle: frame.cardTitle,
    takeaways: frame.takeaways,
    sections,
    table: frame.table,
    steps,
    method: fill(
      `Loan counts and loan types in this guide are ${LATEST_YEAR} federal HMDA figures for all of {county}, compared with ${PREVIOUS_YEAR}. Home values and owner occupancy are Census survey medians for 2019 to 2023 by ZIP code, so they trail current sale prices. Loan limits were read from FHFA and HUD on ${facts.limitsCheckedOn}. Nothing here counts leads, predicts closings or quotes a rate, and none of it is legal or compliance advice.`,
      t,
    ),
    cta: {
      heading: facts.zips.length > 1 ? `See which ${city.city} ZIP codes are open` : `See whether ${city.city}'s ZIP code is open`,
      text: fill(
        facts.zips.length > 1
          ? `Each {city} ZIP code can be held by one YPN USA loan officer at a time. Checking is free and does not reserve anything. A ZIP code locks at the first payment on a paid plan, from {pricePro} a month, and a free account does not hold one.`
          : `ZIP code {topZip} can be held by one YPN USA loan officer at a time. Checking is free and does not reserve anything. It locks at the first payment on a paid plan, from {pricePro} a month, and a free account does not hold it.`,
        t,
      ),
    },
  };
  const words = wordCount(spokePageText(page));
  return { ...page, words, readMinutes: Math.max(2, Math.round(words / 220)) };
}

/** All the words a reader sees in the article body; also what the uniqueness check compares. */
export function spokePageText(page: Pick<SpokePage, "h1" | "takeaways" | "sections" | "table" | "steps" | "method" | "cta">): string {
  return [
    page.h1,
    ...page.takeaways,
    ...page.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
    page.table.caption,
    page.table.head.join(" "),
    ...page.table.rows.map((row) => row.join(" ")),
    page.table.note,
    ...page.steps.flatMap((step) => [step.title, step.text]),
    page.method,
    page.cta.heading,
    page.cta.text,
  ].join("\n");
}

export function cityPageText(page: CityPage): string {
  return [page.h1, page.intro, ...page.local, ...page.faq.flatMap((item) => [item.q, item.a]), ...page.facts.zips.map((zip) => `${zip.zip} ${zip.area}`)].join("\n");
}

export const allSpokePages = (now: Date = new Date()): SpokePage[] => CA_CENTRAL_VALLEY.flatMap((city) => SPOKE_SLUGS.map((spoke) => spokePage(city, spoke, now)));

/** Highest share of five-word phrases a guide has in common with any other guide (0 to 1). */
export function spokeSimilarity(page: SpokePage, all: readonly SpokePage[]): { other: string; score: number } {
  const mine = shingles(spokePageText(page));
  let best = { other: "", score: 0 };
  for (const other of all) {
    if (other.path === page.path) continue;
    const score = jaccard(mine, shingles(spokePageText(other)));
    if (score > best.score) best = { other: other.path, score };
  }
  return best;
}

let indexable: Set<string> | null = null;
/**
 * Guides whose text passes the same uniqueness check as the metro pages. A guide that fails is
 * still served, but with noindex and outside the sitemap, so a near-copy never reaches Google.
 */
export function indexableSpokePaths(): Set<string> {
  if (!indexable) {
    const all = allSpokePages();
    indexable = new Set(all.filter((page) => spokeSimilarity(page, all).score <= UNIQUENESS_THRESHOLD).map((page) => page.path));
  }
  return indexable;
}

/** Every /territories address that belongs in the sitemap. */
export function territorySitemapPaths(): Array<{ path: string; kind: "hub" | "state" | "city" | "spoke" }> {
  const spokes = indexableSpokePaths();
  return [
    { path: TERRITORIES_PATH, kind: "hub" },
    { path: statePath(), kind: "state" },
    ...CA_CENTRAL_VALLEY.map((city) => ({ path: cityPath(city), kind: "city" as const })),
    ...CA_CENTRAL_VALLEY.flatMap((city) => SPOKE_SLUGS.map((spoke) => spokePath(city, spoke)))
      .filter((path) => spokes.has(path))
      .map((path) => ({ path, kind: "spoke" as const })),
  ];
}
