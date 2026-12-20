import { CITY_EXTRA_HMDA } from "@/content/city-markets-data";
import { CITY_MARKETS, CITY_MARKET_YEAR, cityMarketPath, type CityMarket } from "@/content/city-markets";
import { averageLoan, formatCount, formatDollars, sharePercent } from "@/content/market-report";
import { METRO_AREAS, jaccard, shingles, statsFor, statsFromHmda, type MetroAreaStats } from "@/content/metro-areas";
import { METRO_AREA_HMDA, type MetroAreaHmda } from "@/content/metro-areas-data";
import { homeValueLabel, housingForPlaces, type MetroHousing, type MetroHousingZip } from "@/lib/metro-area-housing";
import { allZipPlaces } from "@/lib/geo/zip-geo";
import { zipMarket } from "@/lib/zip-market";

/**
 * Everything a city market page says, computed from numbers: HMDA lending for the metro that contains the
 * city, Census home values for the city's own ZIP codes, and a buyer angle list chosen from the loan mix.
 * Server-only (it reads the Census ZIP code file). No rate, payment or approval claim is made anywhere here.
 */

export const CITY_ANGLE_KEYS = ["fha", "va", "cashout", "denial", "conventional"] as const;
export type CityAngleKey = (typeof CITY_ANGLE_KEYS)[number];

export interface CityAngle {
  key: CityAngleKey;
  title: string;
  /** Short phrase for the H1 and meta description, e.g. "FHA is 26% of local lending". */
  headline: string;
  body: string;
  /** How far this city sits above the 100-metro typical value, as a ratio. Used to rank angles. */
  score: number;
}

export interface DownPayment {
  zip: string;
  homeValue: number;
  topCoded: boolean;
  /** 3.5% and 20% of the Census median home value, to the nearest $100. */
  fha: number;
  twenty: number;
}

export interface CityMarketModel {
  market: CityMarket;
  stats: MetroAreaStats;
  hmda: MetroAreaHmda;
  housing: MetroHousing | null;
  /** ZIP codes shown in the home value table (all of them when there are 8 or fewer). */
  tableZips: MetroHousingZip[];
  down: DownPayment | null;
  /** Middle ZIP code in the state by Census median home value (a ZIP code, not a statewide average). */
  stateMiddle: { value: number; zips: number } | null;
  angles: CityAngle[];
  /** Two paragraphs of local figures: where prices run, and what the metro's loans were for. */
  context: string[];
  faq: Array<{ q: string; a: string }>;
  title: string;
  h1: string;
  description: string;
  intro: string;
  loanTypeRows: Array<{ label: string; count: number; share: number; avg: number | null }>;
}

const hmdaFor = (code: string): MetroAreaHmda => METRO_AREA_HMDA[code] ?? CITY_EXTRA_HMDA[code];
const round100 = (n: number) => Math.round(n / 100) * 100;
const pct = (n: number) => `${n}%`;

let typical: Record<string, number> | null = null;
let allStats: MetroAreaStats[] | null = null;
function top100(): MetroAreaStats[] {
  allStats ??= METRO_AREAS.map((m) => statsFor(m));
  return allStats;
}
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
/** Typical (median) value of each metric across the 100 largest HMDA metros. */
function typicalValues(): Record<string, number> {
  typical ??= {
    fhaShare: median(top100().map((s) => s.fhaShare)),
    vaShare: median(top100().map((s) => s.vaShare)),
    cashOutShare: median(top100().map((s) => s.cashOutShare)),
    denialRate: median(top100().map((s) => s.denialRate)),
    conventionalShare: median(top100().map((s) => s.conventionalShare)),
  };
  return typical;
}
/** How many of the 100 largest metros are below this value on the metric. */
const metrosBelow = (key: keyof MetroAreaStats, value: number) => top100().filter((s) => (s[key] as number) < value).length;

const stateMiddleCache = new Map<string, { value: number; zips: number } | null>();
function stateMiddleValue(state: string): { value: number; zips: number } | null {
  if (stateMiddleCache.has(state)) return stateMiddleCache.get(state) ?? null;
  const values = allZipPlaces()
    .filter((z) => z.state === state)
    .flatMap((z) => {
      const v = zipMarket(z.zip)?.medianHomeValue;
      return v ? [v] : [];
    })
    .sort((a, b) => a - b);
  const result = values.length ? { value: values[Math.floor((values.length - 1) / 2)], zips: values.length } : null;
  stateMiddleCache.set(state, result);
  return result;
}

/** The rows shown in the home value table: every ZIP code when there are few, else five spread across the range. */
function spread(zips: MetroHousingZip[]): MetroHousingZip[] {
  if (zips.length <= 8) return zips;
  const at = (p: number) => zips[Math.round((zips.length - 1) * p)];
  return [at(0), at(0.25), at(0.5), at(0.75), at(1)];
}

function buildAngles(m: CityMarket, s: MetroAreaStats, hmda: MetroAreaHmda, down: DownPayment | null): CityAngle[] {
  const t = typicalValues();
  const area = m.metroShort;
  const n = formatCount(s.originations);
  const ratio = (v: number, base: number) => (base > 0 ? v / base : 1);
  const denialPts = Math.round((s.denialRate - t.denialRate) * 10) / 10;
  const placeOf = (key: keyof MetroAreaStats, v: number) => `higher than ${metrosBelow(key, v)} of the 100 largest metro areas`;

  const lt = hmda.y2024.loanTypes;
  const avgOf = (c: { count: number; sum: number }) => (c.count >= 10 ? formatDollars(averageLoan(c)) : null);
  const fhaAvg = avgOf(lt.fha);
  const convAvg = avgOf(lt.conventional);
  const vaAvg = avgOf(lt.va);
  const all: CityAngle[] = [
    {
      key: "fha",
      title: "Buyers who need a smaller down payment",
      headline: `FHA is ${pct(s.fhaShare)} of local lending`,
      score: ratio(s.fhaShare, t.fhaShare),
      body:
        `FHA loans were ${pct(s.fhaShare)} of the ${n} home loans closed in ${area} in ${CITY_MARKET_YEAR}, ${placeOf("fhaShare", s.fhaShare)} (the typical metro is ${pct(Math.round(t.fhaShare * 10) / 10)}). ` +
        `The average FHA loan was ${fhaAvg ?? "too few to average"}${convAvg ? `, against ${convAvg} for conventional` : ""}. FHA loans can start at 3.5% down for eligible borrowers, compared with the 20% many people assume they need. ` +
        (down
          ? `On a home at the ${m.city} middle ZIP code's Census median value (${homeValueLabel({ homeValue: down.homeValue, topCoded: down.topCoded })}), 3.5% is about ${formatDollars(down.fha)} and 20% is about ${formatDollars(down.twenty)}. `
          : "") +
        `A loan officer can tell you whether you qualify and what else you would pay at closing.`,
    },
    {
      key: "va",
      title: "Veterans and active-duty buyers",
      headline: `VA loans are ${pct(s.vaShare)} of local lending`,
      score: ratio(s.vaShare, t.vaShare),
      body:
        `VA loans were ${pct(s.vaShare)} of ${area}'s ${CITY_MARKET_YEAR} home loans, ${placeOf("vaShare", s.vaShare)} (typical: ${pct(Math.round(t.vaShare * 10) / 10)}). ` +
        `The average VA loan was ${vaAvg ?? "too few to average"}. The VA program can be used with no down payment by eligible veterans, service members and some surviving spouses, and it has its own funding fee and property rules. ` +
        `If you have served, ask about your Certificate of Eligibility before you start house hunting.`,
    },
    {
      key: "cashout",
      title: "Owners who want to use their home equity",
      headline: `${pct(s.cashOutShare)} of loans were cash-out refinances`,
      score: ratio(s.cashOutShare, t.cashOutShare),
      body:
        `Cash-out refinances were ${pct(s.cashOutShare)} of ${area}'s ${CITY_MARKET_YEAR} loans and refinances of all kinds were ${pct(s.refiShare + s.cashOutShare)}, ` +
        `with cash-out ${placeOf("cashOutShare", s.cashOutShare)}. ` +
        `The average cash-out loan was ${formatDollars(s.avgCashOutLoan)}, and ${pct(s.homeImprovementShare)} of loans were for home improvement. A cash-out refinance replaces your mortgage with a larger one, ` +
        `so compare the total cost, not just the monthly payment, before you decide.`,
    },
    {
      key: "denial",
      title: "Getting your application ready",
      headline: `${pct(s.denialRate)} of decided applications were denied`,
      score: 1 + Math.max(0, denialPts) / Math.max(1, t.denialRate),
      body:
        `Of the applications that reached a decision in ${area} in ${CITY_MARKET_YEAR}, ${pct(s.denialRate)} were denied. That is ` +
        (denialPts > 0 ? `${denialPts} points above` : denialPts < 0 ? `${Math.abs(denialPts)} points below` : "in line with") +
        ` the typical metro (${pct(Math.round(t.denialRate * 10) / 10)}). ` +
        `Another ${pct(s.withdrawnRate)} were withdrawn by the applicant and ${pct(s.incompleteRate)} were closed as incomplete. HMDA does not give the reasons. ` +
        `Pulling your free credit reports at AnnualCreditReport.com and gathering pay stubs and bank statements early gives a loan officer more to work with.`,
    },
    {
      key: "conventional",
      title: "Buyers with a larger down payment or strong credit",
      headline: `${pct(s.conventionalShare)} of loans were conventional`,
      score: ratio(s.conventionalShare, t.conventionalShare),
      body:
        `Conventional loans, which are not backed by FHA, VA or USDA, were ${pct(s.conventionalShare)} of ${area}'s ${CITY_MARKET_YEAR} loans, ${placeOf("conventionalShare", s.conventionalShare)}. ` +
        `The average conventional loan was ${convAvg ?? "too few to average"}. Buyers with more savings or stronger credit often compare it against FHA, because mortgage insurance and other costs differ. ` +
        (down ? `At 20% down on the ${m.city} middle ZIP code's median value, the down payment is about ${formatDollars(down.twenty)}. ` : "") +
        `Ask a loan officer to compare the options side by side.`,
    },
  ];
  return all.sort((a, b) => b.score - a.score).slice(0, 3);
}

function buildFaq(m: CityMarket, s: MetroAreaStats, angles: CityAngle[], down: DownPayment | null, housing: MetroHousing | null): Array<{ q: string; a: string }> {
  const faq: Array<{ q: string; a: string }> = [];
  if (down && housing) {
    faq.push({
      q: `How much down payment would a ${m.city} home need?`,
      a: `It depends on the price. The Census median home value is ${homeValueLabel(housing.lowest)} in ${housing.lowest.zip}, ${homeValueLabel(housing.middle)} in ${housing.middle.zip} (the middle ZIP code) and ${homeValueLabel(housing.highest)} in ${housing.highest.zip}. At the middle value, 3.5% down is about ${formatDollars(down.fha)} and 20% down is about ${formatDollars(down.twenty)}. These are arithmetic examples, not a loan offer, and closing costs are extra.`,
    });
  }
  const [first, second] = angles;
  const area = m.metroShort;
  const faqFor = (a: CityAngle): { q: string; a: string } => {
    switch (a.key) {
      case "fha":
        return { q: `Are FHA loans common in ${area}?`, a: `Yes. FHA loans were ${pct(s.fhaShare)} of ${formatCount(s.originations)} home loans closed in ${CITY_MARKET_YEAR} in ${m.areaName}. FHA allows down payments as low as 3.5% for eligible borrowers, and lenders can set stricter rules, so ask a loan officer what applies to you.` };
      case "va":
        return { q: `How many home loans in ${area} are VA loans?`, a: `${pct(s.vaShare)} of the ${formatCount(s.originations)} loans closed in ${CITY_MARKET_YEAR} in ${m.areaName} were VA loans. Eligibility depends on your service record, so start by requesting your Certificate of Eligibility.` };
      case "cashout":
        return { q: `How many borrowers in ${area} refinance to take cash out?`, a: `Cash-out refinances were ${pct(s.cashOutShare)} of loans closed in ${CITY_MARKET_YEAR} in ${m.areaName}. A cash-out refinance replaces your current mortgage with a larger one, so compare the total cost over time with your loan officer.` };
      case "denial":
        return { q: `How often are mortgage applications denied in ${area}?`, a: `In ${CITY_MARKET_YEAR}, ${pct(s.denialRate)} of applications that reached a decision in ${m.areaName} were denied, per public HMDA data. The data does not give reasons. Checking your credit reports for free at AnnualCreditReport.com and gathering your documents early are sensible first steps.` };
      case "conventional":
        return { q: `Do most buyers in ${area} use conventional loans?`, a: `${pct(s.conventionalShare)} of the loans closed in ${CITY_MARKET_YEAR} in ${m.areaName} were conventional. Whether one fits you depends on your down payment, credit and costs such as mortgage insurance, which a loan officer can compare.` };
    }
  };
  faq.push(faqFor(first), faqFor(second));
  faq.push({
    q: `How do I reach a loan officer who serves my ${m.city} ZIP code?`,
    a: `On YPN USA, each ZIP code is held by one licensed loan officer once it is claimed. Use the ZIP code links on this page or start with a few questions, and the loan officer for your ZIP code will follow up. It is free and carries no obligation. YPN USA is marketing technology, not a lender.`,
  });
  return faq;
}


const signed = (a: number, b: number) => {
  const diff = Math.round(((a - b) / b) * 100);
  return diff === 0 ? "about the same as" : `${Math.abs(diff)}% ${diff < 0 ? "below" : "above"}`;
};

function buildContext(m: CityMarket, s: MetroAreaStats, housing: MetroHousing | null, stateMiddle: { value: number; zips: number } | null): string[] {
  const out: string[] = [];
  if (housing) {
    const z = housing.zips;
    const label = (x: MetroHousingZip) => `${homeValueLabel(x)} in ${x.zip}`;
    let p = `The Census publishes a median home value for ${z.length} ZIP codes in ${m.city}. They run from ${label(housing.lowest)} to ${label(housing.highest)}, and the middle one is ${label(housing.middle)}. `;
    if (z.length > 8) {
      const q1 = z[Math.round((z.length - 1) * 0.25)];
      const q3 = z[Math.round((z.length - 1) * 0.75)];
      p += `A quarter of them are at or below ${label(q1)}, and a quarter are at or above ${label(q3)}. `;
    }
    if (stateMiddle) {
      p += `The middle ${m.city} ZIP code is ${signed(housing.middle.homeValue, stateMiddle.value)} the middle ZIP code in ${m.stateName} (${homeValueLabel({ homeValue: stateMiddle.value, topCoded: false })}, across ${stateMiddle.zips.toLocaleString("en-US")} ZIP codes). That compares ZIP codes, not a statewide average. `;
    }
    if (housing.middle.income && !housing.middle.topCoded) {
      p += `Median household income in ${housing.middle.zip} is $${housing.middle.income.toLocaleString("en-US")}, so the median home there costs about ${(Math.round((housing.middle.homeValue / housing.middle.income) * 10) / 10).toFixed(1)} times a year of income.`;
    }
    out.push(p.trim());
  }
  const loans = formatCount(s.originations);
  let q = `Of the ${loans} loans closed in ${m.metroShort} in ${CITY_MARKET_YEAR}, ${pct(s.purchaseShare)} were to buy a home, ${pct(Math.round((s.refiShare + s.cashOutShare) * 10) / 10)} were refinances and ${pct(s.homeImprovementShare)} were for home improvement. The average purchase loan was ${formatDollars(s.avgPurchaseLoan)}`;
  if (housing) q += `, which is ${signed(s.avgPurchaseLoan, housing.middle.homeValue)} the median home value in ${housing.middle.zip}`;
  q += ". ";
  q += s.originationsChange === null
    ? `Federal metro boundaries were redrawn for ${CITY_MARKET_YEAR}, so this page does not compare the count with the year before.`
    : `That is ${s.originationsChange >= 0 ? "up" : "down"} ${Math.abs(s.originationsChange)}% from 2023 in the same area.`;
  out.push(q);
  return out;
}

const MAX_TITLE = 60;
const MAX_DESCRIPTION = 155;

const trimTo = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`);

export function buildCityMarket(m: CityMarket): CityMarketModel {
  const hmda = hmdaFor(m.hmdaCode);
  const stats = statsFromHmda(hmda);
  const housing = housingForPlaces([m.state], m.places, m.minZips);
  const mid = housing?.middle;
  const down: DownPayment | null = mid
    ? { zip: mid.zip, homeValue: mid.homeValue, topCoded: mid.topCoded, fha: round100(mid.homeValue * 0.035), twenty: round100(mid.homeValue * 0.2) }
    : null;
  const angles = buildAngles(m, stats, hmda, down);
  const t = hmda.y2024.loanTypes;
  const n = stats.originations;
  const loanTypeRows = (
    [
      ["Conventional", t.conventional],
      ["FHA", t.fha],
      ["VA", t.va],
      ["USDA", t.usda],
    ] as const
  ).map(([label, cs]) => ({ label, count: cs.count, share: sharePercent(cs.count, n), avg: cs.count >= 10 ? averageLoan(cs) : null }));

  const place = `${m.city}, ${m.state}`;
  const title = trimTo(`${place} Home Loans: ${CITY_MARKET_YEAR} Lending Data | YPN USA`, MAX_TITLE);
  const h1 = `${m.city} home loans: ${angles[0].headline}`;
  const description = trimTo(
    `${m.city} (${m.metroShort}): ${formatCount(n)} home loans in ${CITY_MARKET_YEAR}, ${pct(stats.fhaShare)} FHA, ${pct(stats.vaShare)} VA, ${pct(stats.denialRate)} denied. Local home values and a down payment example.`,
    MAX_DESCRIPTION,
  );
  const intro =
    `${m.areaName.charAt(0).toUpperCase()}${m.areaName.slice(1)} closed ${formatCount(n)} home loans in ${CITY_MARKET_YEAR}, averaging ${formatDollars(stats.avgLoan)} (${formatDollars(stats.avgPurchaseLoan)} for purchases). ` +
    `${m.city}'s own ZIP codes are priced differently from the metro as a whole, so this page shows both: the lending numbers cover ${m.areaName}, and the home values below are for ${m.city} ZIP codes.`;

  return {
    market: m,
    stats,
    hmda,
    housing,
    tableZips: housing ? spread(housing.zips) : [],
    down,
    stateMiddle: stateMiddleValue(m.state),
    angles,
    context: buildContext(m, stats, housing, stateMiddleValue(m.state)),
    faq: buildFaq(m, stats, angles, down, housing),
    title,
    h1,
    description,
    intro,
    loanTypeRows,
  };
}

/** The last FAQ is the same disclosure on every city page, so the uniqueness check leaves it out. */
const ZIP_FAQ_PREFIX = "How do I reach a loan officer";

/** The words that can differ between city pages, for the uniqueness check. */
export function cityMarketText(model: CityMarketModel): string {
  return [model.h1, model.intro, ...model.context, ...model.tableZips.map((z) => `${z.zip} ${z.city} ${homeValueLabel(z)}`), ...model.angles.flatMap((a) => [a.title, a.body]), ...model.faq.filter((f) => !f.q.startsWith(ZIP_FAQ_PREFIX)).flatMap((f) => [f.q, f.a])].join(" ");
}

/** Pages whose wording is more than this much like another city's (numbers masked) stay out of search. */
export const CITY_UNIQUENESS_THRESHOLD = 0.3;

let cache: Map<string, CityMarketModel> | null = null;
export function cityMarketModel(m: CityMarket): CityMarketModel {
  cache ??= new Map();
  let model = cache.get(m.slug);
  if (!model) {
    model = buildCityMarket(m);
    cache.set(m.slug, model);
  }
  return model;
}

/** Highest similarity between this city's page text and any other city's, numbers masked. */
export function cityMaxSimilarity(m: CityMarket): { other: string; score: number } {
  const mine = shingles(cityMarketText(cityMarketModel(m)));
  let best = { other: "", score: 0 };
  for (const o of CITY_MARKETS) {
    if (o.slug === m.slug || o.pilotNoindex) continue;
    const score = jaccard(mine, shingles(cityMarketText(cityMarketModel(o))));
    if (score > best.score) best = { other: o.slug, score };
  }
  return best;
}

/**
 * A city page is indexable only when it has a home value range for its own ZIP codes and its wording is
 * not too close to another city's. Otherwise it still renders for visitors but stays out of search.
 */
export function isCityMarketIndexable(m: CityMarket): boolean {
  return !m.pilotNoindex && Boolean(cityMarketModel(m).housing) && cityMaxSimilarity(m).score < CITY_UNIQUENESS_THRESHOLD;
}

export { cityMarketPath };
export const cityHomeLabel = (z: Pick<MetroHousingZip, "homeValue" | "topCoded">) => homeValueLabel(z);
