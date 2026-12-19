import { METRO_AREAS, isMetroAreaIndexable, jaccard, metroAreaData, shingles, statsFor, type MetroArea } from "@/content/metro-areas";
import { FOCUS_CITY_PAGES, focusTitle } from "@/content/metro-focus";
import { formatCount, formatDollars, sharePercent, type CountSum } from "@/content/market-report";
import { CA_CENTRAL_VALLEY } from "@/content/territories/ca-central-valley";
import { US_STATES } from "@/content/us-states";
import { WP_MARKET_PAGES } from "@/content/wp-import";
import { allZipPlaces, distanceMiles } from "@/lib/geo/zip-geo";
import { zipMarket } from "@/lib/zip-market";

/**
 * State hubs at /markets/<state>, between /markets and the metro reports. Everything here is
 * computed from the HMDA metro file and the Census ZIP code file; add a metro and its state's hub
 * updates itself. A state with no metro report still has a page, but stays out of search results
 * and the sitemap. Server-only: the Census data modules are several hundred KB.
 *
 * A metro that crosses a state line belongs to its first city's state; the other states link to it
 * as "reaches into". Washington, DC has no hub: its one metro report already is that page.
 */
export interface StateMarket {
  code: string;
  name: string;
  slug: string;
  /** Metro reports whose first city is in this state, busiest first. */
  metros: readonly MetroArea[];
  /** Reports that start in another state and reach into this one. */
  reachingIn: readonly MetroArea[];
}

const reports = METRO_AREAS.filter(isMetroAreaIndexable);

export const STATE_MARKETS: readonly StateMarket[] = US_STATES.map((s) => ({
  ...s,
  metros: reports.filter((m) => m.states[0] === s.code),
  reachingIn: reports.filter((m) => m.states[0] !== s.code && m.states.includes(s.code)),
}));

export const stateMarketPath = (s: Pick<StateMarket, "slug">) => `/markets/${s.slug}`;
export const getStateMarket = (slug: string) => STATE_MARKETS.find((s) => s.slug === slug);
export const isStateMarketIndexable = (s: StateMarket) => s.metros.length > 0;
export const INDEXABLE_STATE_MARKETS = STATE_MARKETS.filter(isStateMarketIndexable);

export const stateMarketTitle = (s: StateMarket) => focusTitle(s.name);
export function stateMarketDescription(s: StateMarket): string {
  const text = (kind: string) =>
    `Explore exclusive ZIP code territories across ${s.name} ${kind}. Qualify direct borrowers 24/7 with Cerebro AI without splitting commissions.`;
  return text("real estate markets").length <= 155 ? text("real estate markets") : text("markets");
}

const add = (rows: CountSum[]): CountSum => rows.reduce((t, r) => ({ count: t.count + r.count, sum: t.sum + r.sum }), { count: 0, sum: 0 });

/** The state's metro reports added together. Never call this the whole state. */
export function stateLoanMix(s: StateMarket): { originated: CountSum; rows: Array<[string, CountSum]> } {
  const years = s.metros.map((m) => metroAreaData(m).y2024);
  return {
    originated: add(years.map((y) => y.actions.originated)),
    rows: [
      ["Conventional", add(years.map((y) => y.loanTypes.conventional))],
      ["FHA", add(years.map((y) => y.loanTypes.fha))],
      ["VA", add(years.map((y) => y.loanTypes.va))],
      ["USDA", add(years.map((y) => y.loanTypes.usda))],
      ["Home purchase", add(years.map((y) => y.purposes.purchase))],
      ["Refinance", add(years.map((y) => y.purposes.refinance))],
      ["Cash-out refinance", add(years.map((y) => y.purposes.cashOutRefinance))],
    ],
  };
}

/** Census home values for every ZIP code in the state that has one, lowest first. */
function stateHousing(s: StateMarket) {
  const zips = allZipPlaces()
    .filter((z) => z.state === s.code)
    .flatMap((z) => {
      const value = zipMarket(z.zip)?.medianHomeValue;
      return value ? [{ zip: z.zip, city: z.city, value }] : [];
    })
    .sort((a, b) => a.value - b.value || a.zip.localeCompare(b.zip));
  const at = (share: number) => zips[Math.floor((zips.length - 1) * share)];
  return { count: zips.length, quarter: at(0.25), middle: at(0.5), threeQuarter: at(0.75) };
}

/** Plain sentences about this state's numbers. They differ because the markets differ. */
export function stateMarketFacts(s: StateMarket): string[] {
  const out: string[] = [];
  const { originated, rows } = stateLoanMix(s);
  const share = (label: string) => sharePercent(rows.find(([l]) => l === label)![1].count, originated.count);
  const top = (value: (m: MetroArea) => number) => [...s.metros].sort((a, b) => value(b) - value(a));
  if (s.metros.length > 1) {
    const [busiest] = s.metros;
    const byLoan = top((m) => statsFor(m).avgLoan);
    const low = byLoan[byLoan.length - 1];
    const va = top((m) => statsFor(m).vaShare)[0];
    const fha = top((m) => statsFor(m).fhaShare)[0];
    out.push(
      `${busiest.short} is the busiest of the ${s.metros.length} ${s.name} metros we report on, with ${formatCount(statsFor(busiest).originations)} of their ${formatCount(originated.count)} home loans in 2024.`,
      `Average loans run from ${formatDollars(statsFor(low).avgLoan)} in ${low.short} to ${formatDollars(statsFor(byLoan[0]).avgLoan)} in ${byLoan[0].short}.`,
      va.code === fha.code
        ? `${va.short} leans hardest on government loans: ${statsFor(va).fhaShare}% FHA and ${statsFor(va).vaShare}% VA.`
        : `FHA is strongest in ${fha.short}, at ${statsFor(fha).fhaShare}% of loans, and VA in ${va.short}, at ${statsFor(va).vaShare}%.`,
    );
  } else if (s.metros.length === 1) {
    const m = s.metros[0];
    out.push(
      `${m.short} is the one ${s.name} metro among the country's 100 busiest, ranked ${m.rank} with ${formatCount(statsFor(m).originations)} home loans in 2024.`,
      `Purchases were ${share("Home purchase")}% of those loans and cash-out refinances ${share("Cash-out refinance")}%. The average loan was ${formatDollars(statsFor(m).avgLoan)}.`,
      `FHA made up ${share("FHA")}% and VA ${share("VA")}%.`,
    );
  }
  const h = stateHousing(s);
  out.push(
    `The Census publishes a median home value for ${formatCount(h.count)} ${s.name} ZIP codes. The middle one is ${h.middle.zip} (${h.middle.city}) at ${formatDollars(h.middle.value)}; half of them fall between ${formatDollars(h.quarter.value)} and ${formatDollars(h.threeQuarter.value)}.`,
  );
  if (s.reachingIn.length) {
    const names = new Intl.ListFormat("en-US").format(s.reachingIn.map((m) => m.short));
    const verb = s.reachingIn.length > 1 ? "metros start in other states and reach" : "metro starts in another state and reaches";
    out.push(`The ${names} ${verb} into ${s.name}, so a loan officer working the whole area needs a license on both sides of the line.`);
  }
  return out;
}

/** Other local pages in the state: written city guides and, in California, the Central Valley ones. */
export function stateCityGuides(s: StateMarket): Array<{ label: string; href: string }> {
  const guides = WP_MARKET_PAGES.filter((p) => p.slug.endsWith(`-${s.code.toLowerCase()}`)).map((p) => ({
    label: FOCUS_CITY_PAGES[p.slug] ?? p.title.replace(/ Mortgage Leads & Marketing for Loan Officers$/, ""),
    href: `/markets/${p.slug}`,
  }));
  if (s.code !== "CA") return guides;
  return [...guides, ...CA_CENTRAL_VALLEY.map((c) => ({ label: `${c.city}, CA`, href: `/territories/ca/${c.slug}` }))];
}

const centers = new Map<string, { lat: number; lon: number }>();
function stateCenter(code: string) {
  let center = centers.get(code);
  if (!center) {
    const zips = allZipPlaces().filter((z) => z.state === code);
    center = { lat: zips.reduce((t, z) => t + z.lat, 0) / zips.length, lon: zips.reduce((t, z) => t + z.lon, 0) / zips.length };
    centers.set(code, center);
  }
  return center;
}

/** The closest other states with a metro report, by the middle of each state's ZIP codes. */
export function nearbyStateMarkets(s: StateMarket, count = 4): StateMarket[] {
  const here = stateCenter(s.code);
  return INDEXABLE_STATE_MARKETS.filter((o) => o.code !== s.code)
    .map((state) => ({ state, miles: distanceMiles(here, stateCenter(state.code)) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count)
    .map(({ state }) => state);
}

/** The state step of a breadcrumb trail. Empty for Washington, DC. */
export function stateCrumb(code: string): Array<{ name: string; href: string }> {
  const s = STATE_MARKETS.find((x) => x.code === code.toUpperCase());
  return s ? [{ name: s.name, href: stateMarketPath(s) }] : [];
}

/** Home > Markets > State > City for a city guide; any other trail is returned as it came. */
export function marketCrumbs<T extends { name: string; href: string }>(sectionPath: string, slug: string, trail: readonly T[]) {
  const state = sectionPath === "/markets" ? stateCrumb(slug.slice(-2)) : [];
  return [...trail.slice(0, -1), ...state, ...trail.slice(-1)];
}

const factShingles = (s: StateMarket) => shingles(stateMarketFacts(s).join(" "));
export const stateSimilarity = (a: StateMarket, b: StateMarket) => jaccard(factShingles(a), factShingles(b));
