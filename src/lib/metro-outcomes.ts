/**
 * What happened to home loan applications in the 100 busiest metro areas, 2025 vs 2024.
 *
 * Every figure is worked out from src/content/metro-outcomes.generated.json, which
 * scripts/build-metro-outcomes.mjs builds from the CFPB/FFIEC HMDA Data Browser. The denial rate
 * uses the same definition as the metro pages: denied / (originated + approved but not accepted +
 * denied). Withdrawn and incomplete files are left out because no lender decided them.
 */
import outcomes from "@/content/metro-outcomes.generated.json";
import { METRO_AREAS, metroAreaPath } from "@/content/metro-areas";

export const DENIAL_REPORT_PATH = "/research/mortgage-denial-rates";
export const DENIAL_EMBED_PATH = "/embed/denial-rates";
export const DENIAL_REPORT_CSV_PATH = `${DENIAL_REPORT_PATH}/data.csv`;
export const DENIAL_REPORT_PUBLISHED = "2026-12-25";
export const OUTCOME_YEAR = 2025;
export const OUTCOME_PREV_YEAR = 2024;
export const OUTCOMES_FETCHED_ON: string = outcomes.fetchedOn;

/** [originated, approved not accepted, denied, withdrawn, incomplete] */
export type Outcome = readonly number[];
export type OutcomePurpose = "purchase" | "all";
type YearKey = "2024" | "2025";
type MetroOutcomes = Record<YearKey, Record<OutcomePurpose, Outcome>>;

const DATA = outcomes.metros as unknown as Record<string, MetroOutcomes>;

/** Applications a lender decided. */
export const decided = (o: Outcome) => o[0] + o[1] + o[2];
/** Denied share of decided applications, in percent, one decimal. */
export const denialRate = (o: Outcome) => round1((o[2] / decided(o)) * 100);
const round1 = (value: number) => Math.round(value * 10) / 10;

export interface MetroDenialRow {
  code: string;
  name: string;
  short: string;
  path: string;
  /** 1 = highest home purchase denial rate in 2025. */
  rank: number;
  purchaseRate: number;
  purchaseRatePrev: number;
  /** Percentage points, from the rounded rates a reader can see. */
  purchaseChange: number;
  allRate: number;
  allRatePrev: number;
  purchaseDecided: number;
  originations: number;
  originationsPrev: number;
}

function exactRate(o: Outcome) {
  return o[2] / decided(o);
}

export const METRO_DENIAL_ROWS: readonly MetroDenialRow[] = METRO_AREAS.map((metro) => ({ metro, data: DATA[metro.code] }))
  .sort((a, b) => exactRate(b.data["2025"].purchase) - exactRate(a.data["2025"].purchase))
  .map(({ metro, data }, index) => {
    const purchaseRate = denialRate(data["2025"].purchase);
    const purchaseRatePrev = denialRate(data["2024"].purchase);
    return {
      code: metro.code,
      name: metro.name,
      short: metro.short,
      path: metroAreaPath(metro),
      rank: index + 1,
      purchaseRate,
      purchaseRatePrev,
      purchaseChange: round1(purchaseRate - purchaseRatePrev),
      allRate: denialRate(data["2025"].all),
      allRatePrev: denialRate(data["2024"].all),
      purchaseDecided: decided(data["2025"].purchase),
      originations: data["2025"].all[0],
      originationsPrev: data["2024"].all[0],
    };
  });

/** The 100 metro areas added together. Not a national figure. */
export function combinedOutcome(year: YearKey, purpose: OutcomePurpose): number[] {
  const sum = [0, 0, 0, 0, 0];
  for (const { code } of METRO_AREAS) DATA[code][year][purpose].forEach((value, i) => (sum[i] += value));
  return sum;
}

export function denialSummary() {
  const purchase = combinedOutcome("2025", "purchase");
  const purchasePrev = combinedOutcome("2024", "purchase");
  const all = combinedOutcome("2025", "all");
  const allPrev = combinedOutcome("2024", "all");
  return {
    metros: METRO_DENIAL_ROWS.length,
    purchaseRate: denialRate(purchase),
    purchaseRatePrev: denialRate(purchasePrev),
    allRate: denialRate(all),
    allRatePrev: denialRate(allPrev),
    purchaseDenied: purchase[2],
    purchaseDecided: decided(purchase),
    originations: all[0],
    originationsPrev: allPrev[0],
    purchaseOriginations: purchase[0],
    purchaseOriginationsPrev: purchasePrev[0],
    rose: METRO_DENIAL_ROWS.filter((row) => row.purchaseChange > 0).length,
    fell: METRO_DENIAL_ROWS.filter((row) => row.purchaseChange < 0).length,
    same: METRO_DENIAL_ROWS.filter((row) => row.purchaseChange === 0).length,
  };
}

/** The metro areas whose home purchase denial rate moved the most, in the given direction. */
export function biggestMoves(direction: "up" | "down", count: number): MetroDenialRow[] {
  const sign = direction === "up" ? 1 : -1;
  return METRO_DENIAL_ROWS.filter((row) => row.purchaseChange * sign > 0)
    .sort((a, b) => (b.purchaseChange - a.purchaseChange) * sign || a.rank - b.rank)
    .slice(0, count);
}

/** "+0.8" / "-1.7" / "0.0" percentage points. */
export const formatPoints = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)}`;

export function denialReportCitations(url: string): { text: string; html: string } {
  const title = `Mortgage Denial Rates in 100 Metro Areas, ${OUTCOME_YEAR}`;
  return {
    text: `YPN USA. "${title}." Analysis of public Home Mortgage Disclosure Act (HMDA) data, ${OUTCOME_PREV_YEAR}-${OUTCOME_YEAR}. ${url}`,
    html: `<a href="${url}">${title}</a>, YPN USA analysis of public HMDA data.`,
  };
}

const CSV_HEADER = [
  "rank_by_home_purchase_denial_rate_2025",
  "msa_md_code",
  "metro_area",
  ...(["2025", "2024"] as const).flatMap((year) =>
    (["home_purchase", "all_loans"] as const).flatMap((purpose) =>
      ["originated", "approved_not_accepted", "denied", "withdrawn", "closed_incomplete", "denial_rate_pct"].map((column) => `${purpose}_${column}_${year}`),
    ),
  ),
];

/** The whole data set as CSV, so a reader can check or chart any figure on the page. */
export function denialReportCsv(): string {
  const rows = METRO_DENIAL_ROWS.map((row) => {
    const data = DATA[row.code];
    const cells = (["2025", "2024"] as const).flatMap((year) =>
      (["purchase", "all"] as const).flatMap((purpose) => [...data[year][purpose], denialRate(data[year][purpose])]),
    );
    return [row.rank, row.code, `"${row.name}"`, ...cells].join(",");
  });
  return `${[CSV_HEADER.join(","), ...rows].join("\r\n")}\r\n`;
}
