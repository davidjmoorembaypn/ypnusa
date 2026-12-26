/**
 * "Read next" links between loan officer pages: loan types, neighboring markets, the free
 * calculators and pricing. Each link is picked from data the site already has (distance between
 * cities, federal loan figures), so a page points to pages that fit it and not to a fixed list.
 *
 * Rules: loan officer pages link to loan officer pages only. The borrower pages under
 * /mortgage-loans are a different audience. Never more than MAX_CONTEXTUAL_LINKS on one page.
 */
import {
  METRO_AREAS,
  METRO_AREA_YEAR,
  isMetroAreaIndexable,
  metricMedian,
  metroAreaPath,
  statsFor,
  type MetroArea,
} from "@/content/metro-areas";
import { LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import type { MloMarket } from "@/content/mlo-markets";
import { WP_MARKET_PAGES } from "@/content/wp-import";
import { allZipPlaces, distanceMiles } from "@/lib/geo/zip-geo";

export interface ContextualLink {
  href: string;
  label: string;
}

export const MAX_CONTEXTUAL_LINKS = 5;

const INCOME_CALCULATOR: ContextualLink = {
  href: "/tools/loan-officer-income-calculator",
  label: "Loan officer income calculator: estimate your commission",
};
const ROI_CALCULATOR: ContextualLink = { href: "/roi", label: "Marketing ROI calculator for loan officers" };
const PRICING: ContextualLink = { href: "/pricing", label: "YPN USA plans and pricing" };
/** Guides from the blog that answer the question a loan officer has on the page they are reading. */
const COST_MATH_POST: ContextualLink = { href: "/blog/exclusive-vs-shared-mortgage-leads-real-cost-math", label: "Exclusive vs shared mortgage leads: the real cost math" };
const ZIP_VS_SHARED_POST: ContextualLink = { href: "/blog/exclusive-zip-code-territories-vs-shared-mortgage-leads", label: "Exclusive ZIP codes vs shared mortgage leads" };
const WITHOUT_BUYING_POST: ContextualLink = {
  href: "/blog/how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook",
  label: "How to get mortgage leads without buying them",
};
export const COMPARISON_BLOG_LINKS: readonly ContextualLink[] = [COST_MATH_POST, ZIP_VS_SHARED_POST];

/** The loan type a metro leans toward: FHA or VA when it runs above the typical top-100 metro, else conventional. */
function leadingLoanType(metro: MetroArea): ContextualLink {
  const s = statsFor(metro);
  const fha = s.fhaShare / metricMedian("fhaShare");
  const va = s.vaShare / metricMedian("vaShare");
  if (Math.max(fha, va) <= 1) {
    return { href: "/loan-types/conventional-loan-leads", label: `Reaching conventional borrowers (${s.conventionalShare}% of ${metro.short} loans)` };
  }
  return fha >= va
    ? { href: "/loan-types/fha-loan-leads", label: `Reaching FHA borrowers (${s.fhaShare}% of ${metro.short} loans)` }
    : { href: "/loan-types/va-loan-leads", label: `Reaching VA borrowers (${s.vaShare}% of ${metro.short} loans)` };
}

const metroReport = (m: MetroArea): ContextualLink => ({ href: metroAreaPath(m), label: `${m.short} mortgage market report` });

/** For /markets/metro/<slug>. Neighboring metros are already in that page's comparison table. */
export function metroReportLinks(metro: MetroArea): ContextualLink[] {
  return [leadingLoanType(metro), INCOME_CALCULATOR, ROI_CALCULATOR, WITHOUT_BUYING_POST];
}

const NEIGHBOR_MILES = 150;
/** There are only 20 city guides for the whole country, so "closest" can be a few states away. */
const CITY_GUIDE_MILES = 700;

/** "/markets/winston-salem-nc" -> its name and the middle of the city, from the Census ZIP code file. */
function cityGuidePlace(slug: string) {
  const state = slug.slice(-2).toUpperCase();
  const name = slug.slice(0, -3).replace(/-/g, " ");
  const place = allZipPlaces().find((p) => p.state === state && p.city.toLowerCase() === name);
  return place ? { slug, city: place.city, state, lat: place.lat, lon: place.lon } : null;
}

/** For /markets/<city>-<st>: its own metro report when there is one, the closest other city guides, then next steps. */
export function cityGuideLinks(slug: string): ContextualLink[] {
  const own = METRO_AREAS.find((m) => m.slug === slug && isMetroAreaIndexable(m));
  const here = cityGuidePlace(slug);
  const near = here
    ? WP_MARKET_PAGES.filter((p) => p.slug !== slug)
        .flatMap((p) => cityGuidePlace(p.slug) ?? [])
        .map((p) => ({ p, miles: distanceMiles(here, p) }))
        .filter(({ miles }) => miles <= CITY_GUIDE_MILES)
        .sort((a, b) => a.miles - b.miles)
        .slice(0, own ? 1 : 3)
    : [];
  return [
    ...(own ? [metroReport(own), leadingLoanType(own)] : []),
    ...near.map(({ p }) => ({ href: `/markets/${p.slug}`, label: `${p.city}, ${p.state} loan officer market guide` })),
    INCOME_CALCULATOR,
    PRICING,
  ];
}

type Share = "fhaShare" | "vaShare" | "conventionalShare" | "purchaseShare";

function topMetros(key: Share, count: number, label: (m: MetroArea, share: number) => string): ContextualLink[] {
  return METRO_AREAS.filter(isMetroAreaIndexable)
    .map((m) => ({ m, share: statsFor(m)[key] }))
    .sort((a, b) => b.share - a.share)
    .slice(0, count)
    .map(({ m, share }) => ({ href: metroAreaPath(m), label: label(m, share) }));
}

const metroShare = (what: string) => (m: MetroArea, share: number) => `${m.short}: ${what} were ${share}% of ${METRO_AREA_YEAR} loans`;

/** For /loan-types/<slug>: where that loan type is biggest, plus a related loan type. */
export function loanTypeLinks(slug: string): ContextualLink[] {
  const related: Record<string, ContextualLink[]> = {
    "fha-loan-leads": [...topMetros("fhaShare", 2, metroShare("FHA loans")), { href: "/loan-types/first-time-buyer-leads", label: "First-time buyer leads" }],
    "va-loan-leads": [...topMetros("vaShare", 2, metroShare("VA loans")), { href: "/loan-types/refinance-leads", label: "Refinance leads" }],
    "conventional-loan-leads": [
      ...topMetros("conventionalShare", 2, metroShare("conventional loans")),
      { href: "/loan-types/jumbo-loan-leads", label: "Jumbo loan leads" },
    ],
    "first-time-buyer-leads": [...topMetros("purchaseShare", 2, metroShare("home purchases")), { href: "/loan-types/fha-loan-leads", label: "FHA loan leads" }],
    "jumbo-loan-leads": [{ href: "/loan-types/conventional-loan-leads", label: "Conventional loan leads" }],
    "dscr-loan-leads": [{ href: "/loan-types/investor-mortgage-leads", label: "Real estate investor mortgage leads" }],
    "investor-mortgage-leads": [{ href: "/loan-types/dscr-loan-leads", label: "DSCR loan leads" }],
    "refinance-leads": [{ href: "/loan-types/heloc-leads", label: "HELOC leads" }],
    "heloc-leads": [{ href: "/loan-types/refinance-leads", label: "Refinance leads" }],
    "probate-inherited-property-leads": [
      { href: "/blog/predictive-analytics-probate-mortgage-opportunities", label: "Predictive analytics for probate leads: what it can and can't do" },
      { href: "/loan-types/refinance-leads", label: "Refinance leads" },
    ],
  };
  return [...(related[slug] ?? []), INCOME_CALCULATOR, PRICING];
}

/** For the comparison pages (/vs, /compare): work out the numbers before choosing a vendor. */
export function comparisonLinks(): ContextualLink[] {
  return [ROI_CALCULATOR, INCOME_CALCULATOR, { href: "/loan-types", label: "Mortgage leads by loan type" }, ...COMPARISON_BLOG_LINKS];
}

/** For /loan-officers/<city>: the closest other city pages, so none hangs off the hub page alone. */
export function nearbyMarketLinks(market: MloMarket, count = 4): ContextualLink[] {
  const here = { lat: market.latitude, lon: market.longitude };
  return LOAN_OFFICER_MARKETS.filter((m) => m.slug !== market.slug)
    .map((m) => ({ m, miles: distanceMiles(here, { lat: m.latitude, lon: m.longitude }) }))
    .filter(({ miles }) => miles <= NEIGHBOR_MILES)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count)
    .map(({ m }) => ({ href: `/loan-officers/${m.slug}`, label: `${m.city}, ${m.stateCode} loan officer market` }));
}
