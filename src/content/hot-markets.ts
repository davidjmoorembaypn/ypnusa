/**
 * Fastest-growing purchase and refinance markets for loan officers (/loan-officers/<slug>), built
 * December 2026.
 *
 * Which markets: the 15 of the 100 large metro areas on /markets/metro where home purchase plus
 * refinance loans grew the most from 2024 to 2025, by federal (HMDA) loan counts. The 2025 counts
 * and the ranked list live in hot-markets.json; the 2024 counts are the ones the metro pages
 * already use (metro-areas-data.ts). Nothing here is typed by hand: the ZIP codes, coordinates and
 * every number come from those files, and hot-markets.test.ts fails if the list in the JSON stops
 * matching the numbers.
 *
 * "Fastest-growing" means closed-loan counts only. There is no days-on-market, price or lead data
 * here, so the pages never say a market is fast in that sense. Most of the growth is refinance,
 * and purchase loans fell in some of these markets: the copy has a branch for that and must never
 * say purchases grew where they did not.
 *
 * The Cerebro sentences restate what this page already says Cerebro does (CEREBRO_POINTS in
 * mlo-market-page.tsx and the Visalia entry); do not add new claims about Cerebro here.
 *
 * These are kept out of MLO_MARKETS on purpose: that list also feeds the "nearby open ZIP codes"
 * suggestions (src/lib/zip-availability.ts), and these pages must not change what it suggests.
 */
import data from "@/content/hot-markets.json";
import { CA_CITY_MARKETS, CA_TOWN_MARKETS, CEREBRO_LINES } from "@/content/california-city-markets";
import { MLO_MARKETS, type HotMarketFacts, type MloMarket } from "@/content/mlo-markets";
import { METRO_AREAS, metroAreaData, metroAreaPath, type MetroArea } from "@/content/metro-areas";
import { averageLoan, formatCount, formatDollars } from "@/content/market-report";
import { allZipPlaces, type ZipPlace } from "@/lib/geo/zip-geo";
import { estimateZipDemand } from "@/lib/zip-demand";

export const HOT_MARKET_YEAR = data.year;
export const HOT_MARKET_PREV_YEAR = data.previousYear;
export const HOT_MARKET_SOURCE = "CFPB / FFIEC HMDA Data Browser";
export const HOT_MARKET_DATA_FETCHED_ON = data.fetchedOn;

type LatestPurposes = { purchase: number; purchaseDollars: number; refinance: number; cashOutRefinance: number };
const LATEST = data.latestYearPurposes as Record<string, LatestPurposes>;

const pctChange = (now: number, before: number) => Math.round((now / before - 1) * 1000) / 10;

export interface PurposeGrowth {
  /** Purchase + refinance + cash-out refinance loans closed, previous year and latest year. */
  loansPrev: number;
  loansNow: number;
  purchasePrev: number;
  purchaseNow: number;
  /** Refinance and cash-out refinance together. */
  refiPrev: number;
  refiNow: number;
  growth: number;
  purchaseGrowth: number;
  refiGrowth: number;
  /** Average purchase loan in the latest year, rounded to $1,000 like the metro pages. */
  avgPurchaseLoan: number;
}

/** Purchase and refinance growth for a metro, latest year against the year before. */
export function purposeGrowth(m: Pick<MetroArea, "code">): PurposeGrowth | null {
  const now = LATEST[m.code];
  if (!now) return null;
  const before = metroAreaData(m).y2024.purposes;
  const refiPrev = before.refinance.count + before.cashOutRefinance.count;
  const refiNow = now.refinance + now.cashOutRefinance;
  const loansPrev = before.purchase.count + refiPrev;
  const loansNow = now.purchase + refiNow;
  return {
    loansPrev,
    loansNow,
    purchasePrev: before.purchase.count,
    purchaseNow: now.purchase,
    refiPrev,
    refiNow,
    growth: pctChange(loansNow, loansPrev),
    purchaseGrowth: pctChange(now.purchase, before.purchase.count),
    refiGrowth: pctChange(refiNow, refiPrev),
    avgPurchaseLoan: averageLoan({ count: now.purchase, sum: now.purchaseDollars }),
  };
}

/** Every metro, fastest purchase and refinance growth first. */
export function rankedByPurposeGrowth(): Array<{ metro: MetroArea; growth: PurposeGrowth }> {
  return METRO_AREAS.flatMap((metro) => {
    const growth = purposeGrowth(metro);
    return growth ? [{ metro, growth }] : [];
  }).sort((a, b) => b.growth.loansNow / b.growth.loansPrev - a.growth.loansNow / a.growth.loansPrev);
}

/** How many metro areas were ranked. */
export const HOT_MARKET_POOL = Object.keys(LATEST).length;

const ordinal = (n: number) => {
  const tens = n % 100;
  return `${n}${tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};
const signed = (v: number) => `${v > 0 ? "+" : ""}${v}%`;
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);

/** How many of the ranked metros saw purchase loans alone grow 10% or more. */
const DOUBLE_DIGIT_PURCHASE = () => rankedByPurposeGrowth().filter((r) => r.growth.purchaseGrowth >= 10).length;

function introFor(city: string, metro: MetroArea, g: PurposeGrowth, rank: number): string {
  const place = `the ${metro.name} metro area`;
  const prev = formatCount(g.loansPrev);
  const now = formatCount(g.loansNow);
  const standing = rank === 1 ? "the fastest growth" : `the ${ordinal(rank)} fastest growth`;
  const pool = `among the ${HOT_MARKET_POOL} largest metro areas in the federal loan data`;
  const lead = [
    `Lenders in ${place} closed ${now} purchase and refinance loans in ${HOT_MARKET_YEAR}, up from ${prev} the year before. That ${g.growth}% rise is ${standing} ${pool}.`,
    `Purchase and refinance lending in ${place} grew ${g.growth}% in a year: ${prev} loans in ${HOT_MARKET_PREV_YEAR}, ${now} in ${HOT_MARKET_YEAR}. It is ${standing} ${pool}.`,
    `${city} ranks ${ordinal(rank)} for purchase and refinance growth ${pool}. Closed loans in ${place} went from ${prev} to ${now}, up ${g.growth}%.`,
    `${now} purchase and refinance loans closed in ${place} in ${HOT_MARKET_YEAR}, against ${prev} in ${HOT_MARKET_PREV_YEAR}. At ${g.growth}%, the ${city} area had ${standing} ${pool}.`,
    `In one year, ${place} added ${formatCount(g.loansNow - g.loansPrev)} purchase and refinance loans (${prev} to ${now}). The ${g.growth}% gain puts the ${city} area ${ordinal(rank)} ${pool}.`,
  ][rank % 5];
  const ypn = [
    `On YPN USA, one loan officer per ZIP code gets a local page for ${city} borrowers and Cerebro answering them 24/7.`,
    `YPN USA gives each ${city} ZIP code to one loan officer at a time, with a local page and Cerebro answering borrowers around the clock.`,
    `Hold a ZIP code in ${city} on YPN USA and no other YPN USA loan officer can claim it while you do. You get a local page, and Cerebro answers borrowers day and night.`,
    `Each ${city} ZIP code on YPN USA belongs to a single loan officer, who gets the local page for it and Cerebro to answer borrowers at any hour.`,
  ][rank % 4];
  return `${lead} ${ypn}`;
}

export type HotMarketDriver = "purchase" | "refinanceOnly" | "refinance" | "both";
const refiShareOfGrowthFor = (g: PurposeGrowth) => Math.round(((g.refiNow - g.refiPrev) / (g.loansNow - g.loansPrev)) * 100);
/**
 * What explains a market's growth; decides which paragraph it gets. "refinanceOnly" is a market
 * where purchase loans did not grow at all, so every added loan (and more) was a refinance.
 */
export const driverOf = (g: PurposeGrowth): HotMarketDriver =>
  g.purchaseGrowth >= 10 ? "purchase" : g.purchaseNow <= g.purchasePrev ? "refinanceOnly" : refiShareOfGrowthFor(g) >= 75 ? "refinance" : "both";

/** `turn` counts markets with the same driver, so neighbours in the ranking never get the same wording. */
function whyHereFor(city: string, g: PurposeGrowth, rank: number, turn: number): string {
  const refiNums = `${formatCount(g.refiPrev)} to ${formatCount(g.refiNow)} (${signed(g.refiGrowth)})`;
  const purchaseNums = `${formatCount(g.purchasePrev)} to ${formatCount(g.purchaseNow)} (${signed(g.purchaseGrowth)})`;
  const refiShareOfGrowth = refiShareOfGrowthFor(g);
  const avg = formatDollars(g.avgPurchaseLoan);
  const driver = driverOf(g);
  const purchaseShare = Math.round((g.purchaseNow / g.loansNow) * 100);
  let read: string;
  if (driver === "purchase") {
    const n = DOUBLE_DIGIT_PURCHASE();
    const few = n === 1 ? `the only one of the ${HOT_MARKET_POOL} ranked markets` : `one of only ${n} of the ${HOT_MARKET_POOL} ranked markets`;
    read = [
      `The ${city} area is ${few} where purchase loans alone grew 10% or more: ${purchaseNums}. Refinances, cash-out included, rose ${g.refiGrowth}%, and the average purchase loan was ${avg}.`,
      `Buyers carried real weight around ${city}. Purchase loans went from ${purchaseNums}, a double-digit gain, and the ${city} area is ${few} to manage one, while refinances rose ${g.refiGrowth}%. The average purchase loan here was ${avg}.`,
    ][turn % 2];
  } else if (driver === "refinanceOnly") {
    read = [
      `All of the growth around ${city} was refinance. Refinance loans, cash-out included, went from ${refiNums}, while purchase loans slipped from ${purchaseNums}. The added loans here came from homeowners, not buyers.`,
      `Refinances explain the ${city} number on their own: ${refiNums} with cash-out included. Purchase loans went the other way, from ${purchaseNums}, at an average of ${avg}. A page for this market should speak to people who already own.`,
      `Fewer people bought and many more refinanced around ${city}. Purchase loans moved from ${purchaseNums}; refinances and cash-outs from ${refiNums}. That makes current homeowners the larger opening for a loan officer here.`,
    ][turn % 3];
  } else if (driver === "refinance") {
    read = [
      `Refinance loans, cash-out included, went from ${refiNums}, which is ${refiShareOfGrowth}% of the added loans. Purchase loans went from ${purchaseNums}. More ${city}-area homeowners refinanced than the year before, so a quick first answer helps you be the one they talk to.`,
      `Homeowners drove most of the change around ${city}: refinances and cash-outs moved from ${refiNums} and account for ${refiShareOfGrowth}% of the growth. Purchases were still ${purchaseShare}% of these loans, moving from ${purchaseNums}.`,
      `${refiShareOfGrowth}% of the ${city} area's added loans were refinances, which climbed from ${refiNums} with cash-out included. Purchase loans rose from ${purchaseNums}, at an average of ${avg}. More people who already own a home took out a loan here than the year before.`,
      `The ${city} story is mostly refinance. Rate-and-term and cash-out loans together rose from ${refiNums}; purchase loans from ${purchaseNums}. With ${refiShareOfGrowth}% of the growth coming from people who already own, your page should speak to them as well as to buyers.`,
    ][turn % 4];
  } else {
    read = [
      `Both sides grew around ${city}: purchase loans went from ${purchaseNums}, and refinances rose ${g.refiGrowth}% to ${formatCount(g.refiNow)}. Purchases are still ${purchaseShare}% of these loans, with an average purchase loan of ${avg}.`,
      `The ${city} area's growth was split. Refinances, cash-out included, went from ${refiNums} and made up ${refiShareOfGrowth}% of the added loans; purchase loans supplied the rest, moving from ${purchaseNums} at an average of ${avg}.`,
      `Neither buyers nor homeowners explain the ${city} area alone. Purchase loans moved from ${purchaseNums}, refinances from ${refiNums}. A loan officer here needs a page that answers both kinds of borrower.`,
    ][turn % 3];
  }
  return `${read} ${CEREBRO_LINES[rank % CEREBRO_LINES.length]}`;
}

/**
 * Up to six ZIP codes where people live, from the market's main city first and then the metro's
 * other named places if the city has fewer than three. "Where people live" means the Census lists
 * a population, which leaves out PO-box and single-building ZIP codes. Most populous first.
 */
function sampleZips(metro: MetroArea, city: string, stateCode: string): ZipPlace[] {
  const populated = (place: string) =>
    allZipPlaces()
      .filter((z) => z.state === stateCode && z.city.toLowerCase() === place.toLowerCase())
      .map((z) => ({ z, population: estimateZipDemand(z.zip)?.population ?? 0 }))
      .filter((x) => x.population > 0)
      .sort((a, b) => b.population - a.population || a.z.zip.localeCompare(b.z.zip));
  let picks = populated(city);
  for (const place of metro.places) {
    if (picks.length >= 3) break;
    if (place !== city) picks = [...picks, ...populated(place)];
  }
  return picks
    .slice(0, 6)
    .map((x) => x.z)
    .sort((a, b) => a.zip.localeCompare(b.zip));
}

const turns: Record<HotMarketDriver, number> = { purchase: 0, refinanceOnly: 0, refinance: 0, both: 0 };

function buildHotMarket(entry: { metroSlug: string; city: string; stateCode: string; stateName: string }, index: number): MloMarket {
  const metro = METRO_AREAS.find((m) => m.slug === entry.metroSlug);
  const growth = metro ? purposeGrowth(metro) : null;
  if (!metro || !growth) throw new Error(`hot-markets.json: ${entry.metroSlug} is not one of the metro areas with figures`);
  const rank = index + 1;
  // Only the 15 in hot-markets.json may be called "fastest-growing"; any other metro states its rank.
  const top = rank <= data.markets.length;
  const zips = sampleZips(metro, entry.city, entry.stateCode);
  // Lakewood-New Brunswick, NJ has only two: one ZIP code where people live in each named place.
  if (zips.length < 2) throw new Error(`hot-markets.json: fewer than 2 residential ZIP codes found for ${entry.metroSlug}`);
  const mean = (pick: (z: ZipPlace) => number) => Math.round((zips.reduce((sum, z) => sum + pick(z), 0) / zips.length) * 10000) / 10000;
  const nearby = metro.places.filter((p) => p !== entry.city);
  const hot: HotMarketFacts = {
    rank,
    metroName: metro.name,
    metroPath: metroAreaPath(metro),
    growth: growth.growth,
    purchaseGrowth: growth.purchaseGrowth,
    refiGrowth: growth.refiGrowth,
    loansNow: growth.loansNow,
    loansPrev: growth.loansPrev,
    purchaseNow: growth.purchaseNow,
    refiNow: growth.refiNow,
  };
  return {
    slug: metro.slug,
    city: entry.city,
    stateCode: entry.stateCode,
    stateName: entry.stateName,
    zipCodes: zips.map((z) => z.zip),
    nearby,
    title: `${entry.city}, ${entry.stateCode} Loan Officers: Exclusive ZIP Codes | YPN USA`,
    description: `${entry.city}-area purchase and refinance loans rose ${growth.growth}% in ${HOT_MARKET_YEAR} (HMDA). One YPN USA loan officer per ZIP code, with Cerebro answering borrowers 24/7.`,
    cardBlurb: `${entry.city}-area purchase and refinance loans up ${growth.growth}% in ${HOT_MARKET_YEAR}${nearby.length ? `. Includes ${list(nearby)}` : ""}.`,
    h1: top
      ? `${entry.city} loan officers: claim your ZIP code in one of the fastest-growing loan markets`
      : `${entry.city} loan officers: claim your ZIP code where purchase and refinance loans rose ${growth.growth}%`,
    intro: introFor(entry.city, metro, growth, rank),
    whyHere: whyHereFor(entry.city, growth, rank, turns[driverOf(growth)]++),
    latitude: mean((z) => z.lat),
    longitude: mean((z) => z.lon),
    hot,
  };
}

/** The 15 fastest-growing purchase and refinance markets, fastest first. */
export const HOT_MARKETS: readonly MloMarket[] = data.markets.map(buildHotMarket);

/**
 * California metro areas in the top half of the ranking that are not among the 15 above, so they
 * had no page of their own. Built the same way, with their real rank and never the words
 * "fastest-growing". Fresno is left out: it has a territory page under /territories/ca/fresno.
 */
export const CA_METRO_MARKETS: readonly MloMarket[] = rankedByPurposeGrowth().flatMap((r, index) => {
  const rank = index + 1;
  if (!r.metro.slug.endsWith("-ca") || rank <= data.markets.length || rank > HOT_MARKET_POOL / 2) return [];
  return [buildHotMarket({ metroSlug: r.metro.slug, city: r.metro.places[0], stateCode: "CA", stateName: "California" }, index)];
});

/** Every /loan-officers/<slug> page: the hand-written markets (Visalia first), then the generated ones. */
export const LOAN_OFFICER_MARKETS: readonly MloMarket[] = [...MLO_MARKETS, ...HOT_MARKETS, ...CA_METRO_MARKETS, ...CA_CITY_MARKETS, ...CA_TOWN_MARKETS];

/** The fastest-growing market page built on this metro report, if there is one. */
export function hotMarketForMetroPath(metroReportPath: string): MloMarket | undefined {
  return HOT_MARKETS.find((m) => m.hot?.metroPath === metroReportPath);
}

export function getLoanOfficerMarket(slug: string): MloMarket | undefined {
  return LOAN_OFFICER_MARKETS.find((market) => market.slug === slug);
}

/** The words unique to one market's page, for the uniqueness check in hot-markets.test.ts. */
export const hotMarketPageText = (market: MloMarket) => [market.h1, market.intro, market.whyHere, market.cardBlurb].join(" ");
