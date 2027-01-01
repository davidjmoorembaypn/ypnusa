import type { MetadataRoute } from "next";
import { INDEXABLE_POSTS, TOPIC_CLUSTERS } from "@/lib/seo/clusters";
import { PROGRAM_LIST } from "@/lib/programs";
import { MARKETING_SITE_URL } from "@/lib/site";
import { cityMarketFacts } from "@/content/california-city-markets";
import { HOT_MARKET_DATA_FETCHED_ON, LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import { REPORT_COUNTIES, countyReportPeriod } from "@/content/market-report";
import { CITY_MARKETS, CITY_MARKET_HUB_PATH, cityMarketPath } from "@/content/city-markets";
import { CITY_HMDA_FETCHED_ON } from "@/content/city-markets-data";
import { isCityMarketIndexable } from "@/lib/city-market";
import { METRO_AREAS, METRO_AREA_HUB_PATH, isMetroAreaIndexable, metroAreaPath } from "@/content/metro-areas";
import { INDEXABLE_STATE_MARKETS, stateMarketPath } from "@/lib/state-markets";
import { LOAN_LIMITS_CHECKED_ON, LOAN_LIMITS_HUB_PATH, LOAN_LIMIT_STATES, isLoanLimitStateIndexable, loanLimitStatePath } from "@/lib/loan-limits";
import { BANK_STATEMENT_CALC_PATH, NICHE_CALC_LAST_MODIFIED, SHORT_TERM_RENTAL_CALC_PATH } from "@/content/niche-calculators";
import { MLO_TOOLS_CHECKED_ON, MLO_TOOLS_PATH } from "@/content/mlo-tools";
import { BUNDLED_MONITOR, MONITOR_PATH } from "@/lib/central-valley-monitor";
import { METRO_AREA_DATA_FETCHED_ON } from "@/content/metro-areas-data";
import { DENIAL_REPORT_PATH, DENIAL_REPORT_PUBLISHED } from "@/lib/metro-outcomes";
import { RATE_SHEET_LINKS_CHECKED_ON } from "@/content/rate-sheet-directory";
import { SPANISH_ZIPS } from "@/content/borrower-zip-pages-es";
import { CLAIM_PAGE_PATH } from "@/lib/zip-seat";
import { indexableZips, spanishZipUrl, zipCanonicalUrl } from "@/lib/zip-index";
import { COMPARE_PAGES } from "@/content/compare-pages";
import { TERRITORIES_REVIEWED_ON } from "@/components/territories/json-ld";
import { territorySitemapPaths } from "@/lib/territories";
import { REPORT_PATH, REPORT_PUBLISHED } from "@/lib/demand-report";
import {
  BANK_STATEMENT_PATH,
  SELF_EMPLOYED_HUB_PATH,
  SELF_EMPLOYED_LAST_MODIFIED,
  SELF_EMPLOYED_COUNTY_ANGLES,
  selfEmployedCountyPath,
} from "@/content/self-employed-loans";
import { LIFE_EVENT_GUIDES, LIFE_EVENT_HUB_PATH, LIFE_EVENT_REVIEWED_ON, lifeEventGuidePath } from "@/content/life-event-mortgages";
import { COMPARISON_GUIDES, COMPARISON_GUIDES_LAST_MODIFIED } from "@/content/comparison-guides";
import {
  WP_TOP_PAGES,
  WP_MARKET_PAGES,
  WP_LOAN_TYPE_PAGES,
  WP_VS_PAGES,
  WP_PLATFORM_PAGES,
  WP_FEATURES_SUBPAGES,
  WP_MLO_MARKETING_PAGES,
  WP_TERRITORY_PAGES,
  type WpImportedPage,
} from "@/content/wp-import";

/** Rebuilt hourly so a newly claimed ZIP code's page joins the sitemap (and a released one leaves). */
export const revalidate = 3600;

/**
 * Intentionally small sitemap for the product app.
 * Do NOT regenerate tens of thousands of city/ZIP URLs here — that pattern on
 * app.ypnus.com is already flooding Google's "Not indexed" queue.
 *
 * Every URL is on the canonical ypnus.com origin (app.ypnus.com 301s there). It is a
 * constant rather than the request's Host header so the sitemap stays static.
 */
/**
 * Imported WordPress top-level pages that are not landing pages (old portal and
 * invoicing stubs, WP's own sitemap/directory, post-checkout pages) or that duplicate
 * a native page (/terms and /privacy redirect to /terms-of-service and /privacy-policy).
 */
const SITEMAP_EXCLUDED_TOP_SLUGS = new Set([
  "doublescale-booking",
  "doublescale-invoice",
  "doublescale-proposal",
  "doublescale-support-portal",
  "client-portal",
  "welcome",
  "sitemap",
  "site-directory",
  "terms",
  "privacy",
  "thank-you",
  "checkout-cancel",
]);
// Bump this when a legal page's content actually changes, so lastModified
// reflects a real revision date instead of every sitemap regeneration.
// Same rule for marketing pages: a lastmod that changes on every request is ignored by crawlers.
const MARKETING_LAST_MODIFIED = new Date("2026-10-15T00:00:00.000Z");
/** Home values by ZIP code, a payment calculator and neighboring metros added to every metro page. */
const METRO_PAGES_UPDATED_ON = new Date("2026-12-19");
/** The Central Valley city pages under /loan-officers went live on this day. */
const CA_CITY_PAGES_ADDED_ON = new Date("2026-12-16");
const CA_TOWN_PAGES_ADDED_ON = new Date("2026-12-17");
/** Pages added or rewritten for the Nov 2026 SEO plan (home, /cerebro, /teams, /roi, /loan-officers, pillars, /book). */
const SEO_PLAN_LAST_MODIFIED = new Date("2026-11-08T00:00:00.000Z");
const ACQUISITION_PAGES_LAST_MODIFIED = new Date("2026-12-04T00:00:00.000Z");
// The simpler homepage and the pages its sections moved to (/features, /pricing, /cerebro).
const HOMEPAGE_REDESIGN_LAST_MODIFIED = new Date("2026-12-29T00:00:00.000Z");
/** Loan Officer Market Report (HMDA county data), first published Nov 2026. */
const MARKET_REPORT_LAST_MODIFIED = new Date("2026-12-26T00:00:00.000Z");
const SPANISH_PAGES_LAST_MODIFIED = new Date("2026-12-31T00:00:00.000Z");
const LEGAL_PAGES_LAST_MODIFIED = new Date("2026-09-13T00:00:00.000Z");
/** "Claim Your ZIP Code" territory map page, added Dec 31 2026. */
const CLAIM_PAGE_LAST_MODIFIED = new Date("2026-12-31T00:00:00.000Z");
/** Loan officer text opt-in page, added Nov 23 2026. */
const SMS_OPT_IN_LAST_MODIFIED = new Date("2026-11-23T00:00:00.000Z");

function wpPageEntries(origin: string, sectionPath: string, pages: readonly WpImportedPage[]) {
  return pages.map((page) => ({
    url: `${origin}${sectionPath}/${page.slug}`,
    lastModified: new Date(page.modified),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = MARKETING_SITE_URL;
  return [
    { url: `${origin}/`, lastModified: HOMEPAGE_REDESIGN_LAST_MODIFIED, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/cerebro`, lastModified: HOMEPAGE_REDESIGN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.9 },
    { url: `${origin}/teams`, lastModified: SEO_PLAN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/roi`, lastModified: SEO_PLAN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/features`, lastModified: HOMEPAGE_REDESIGN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.9 },
    { url: `${origin}/pricing`, lastModified: HOMEPAGE_REDESIGN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.9 },
    { url: `${origin}/loan-officers`, lastModified: SEO_PLAN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.9 },
    ...LOAN_OFFICER_MARKETS.map((market) => ({
      url: `${origin}/loan-officers/${market.slug}`,
      lastModified: market.hot ? new Date(HOT_MARKET_DATA_FETCHED_ON) : cityMarketFacts(market)?.town ? CA_TOWN_PAGES_ADDED_ON : cityMarketFacts(market) ? CA_CITY_PAGES_ADDED_ON : MARKETING_LAST_MODIFIED,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    // /territories: hub, state, 10 city pages and their guides. A guide that fails the uniqueness
    // check is served noindex and left out here (see indexableSpokePaths).
    ...territorySitemapPaths().map((entry) => ({
      url: `${origin}${entry.path}`,
      lastModified: new Date(`${TERRITORIES_REVIEWED_ON}T00:00:00.000Z`),
      changeFrequency: "weekly" as const,
      priority: entry.kind === "city" ? 0.9 : 0.8,
    })),
    { url: `${origin}${DENIAL_REPORT_PATH}`, lastModified: new Date(DENIAL_REPORT_PUBLISHED), changeFrequency: "yearly", priority: 0.8 },
    { url: `${origin}${MONITOR_PATH}`, lastModified: new Date(BUNDLED_MONITOR.fetchedOn), changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/research`, lastModified: MARKET_REPORT_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    ...REPORT_COUNTIES.map((county) => ({
      url: `${origin}/research/${county.slug}`,
      lastModified: new Date(countyReportPeriod(county).fetchedOn),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    // "Best X" / "X alternatives" comparison guides (src/content/comparison-guides.ts).
    ...COMPARISON_GUIDES.map((guide) => ({
      url: `${origin}${guide.path}`,
      lastModified: guide.path === "/best-crm-for-loan-officers"
        ? ACQUISITION_PAGES_LAST_MODIFIED
        : new Date(`${COMPARISON_GUIDES_LAST_MODIFIED}T00:00:00.000Z`),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    { url: `${origin}/about`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/media`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.5 },
    { url: `${origin}/investors`, lastModified: new Date("2026-12-19"), changeFrequency: "monthly", priority: 0.4 },
    { url: `${origin}/book`, lastModified: SEO_PLAN_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/book/ai-real-estate-advantage`, lastModified: new Date("2026-11-24"), priority: 0.7 },
    { url: `${origin}/book/ai-lead-follow-up`, lastModified: new Date("2026-11-24"), priority: 0.7 },
    { url: `${origin}/claim-territory`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}${CLAIM_PAGE_PATH}`, lastModified: CLAIM_PAGE_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/check-zip`, lastModified: ACQUISITION_PAGES_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/consultation`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.8 },
    { url: `${origin}/blog`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "weekly", priority: 0.7 },
    { url: `${origin}/mortgage-loans`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.9 },
    // County loan limits (FHFA 2026 and 2027). Only states with a county above the baseline are indexable.
    { url: `${origin}${LOAN_LIMITS_HUB_PATH}`, lastModified: new Date(LOAN_LIMITS_CHECKED_ON), changeFrequency: "monthly", priority: 0.7 },
    ...LOAN_LIMIT_STATES.filter((s) => isLoanLimitStateIndexable(s.code)).map((s) => ({
      url: `${origin}${loanLimitStatePath(s)}`,
      lastModified: new Date(LOAN_LIMITS_CHECKED_ON),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    { url: `${origin}/embed`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.6 },
    { url: `${origin}${MLO_TOOLS_PATH}`, lastModified: new Date(MLO_TOOLS_CHECKED_ON), changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/tools/loan-officer-income-calculator`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.7 },
    ...[BANK_STATEMENT_CALC_PATH, SHORT_TERM_RENTAL_CALC_PATH].map((path) => ({
      url: `${origin}${path}`,
      lastModified: new Date(`${NICHE_CALC_LAST_MODIFIED}T00:00:00.000Z`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${origin}/tools/equity`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.6 },
    { url: `${origin}/tools/gbp-optimizer`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.6 },
    { url: `${origin}/tools/website-seo-check`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/tools/social-writer`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.6 },
    // Three head-to-head comparison pages and the quarterly demand report: the only editorial URLs added Nov 19, 2026.
    ...COMPARE_PAGES.map((page) => ({
      url: `${origin}${page.path}`,
      lastModified: new Date(`${page.dateModified}T00:00:00.000Z`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${origin}${REPORT_PATH}`, lastModified: new Date(`${REPORT_PUBLISHED}T00:00:00.000Z`), changeFrequency: "monthly", priority: 0.7 },
    { url: `${origin}/teams/territory-audit`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "monthly", priority: 0.6 },
    { url: `${origin}/rate-sheets`, lastModified: new Date(`${RATE_SHEET_LINKS_CHECKED_ON}T00:00:00.000Z`), changeFrequency: "monthly", priority: 0.6 },
    ...PROGRAM_LIST.map((program) => ({
      url: `${origin}/mortgage-loans/${program.toLowerCase()}`,
      lastModified: program === "DSCR" ? new Date(`${SELF_EMPLOYED_LAST_MODIFIED}T00:00:00.000Z`) : MARKETING_LAST_MODIFIED,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    // Self-employed and investor borrower pages (src/content/self-employed-loans.ts). The DSCR
    // page above was rewritten the same day, so it shares this lastmod.
    ...[BANK_STATEMENT_PATH, SELF_EMPLOYED_HUB_PATH, ...REPORT_COUNTIES.filter((c) => SELF_EMPLOYED_COUNTY_ANGLES[c.slug]).map(selfEmployedCountyPath)].map((path) => ({
      url: `${origin}${path}`,
      lastModified: new Date(`${SELF_EMPLOYED_LAST_MODIFIED}T00:00:00.000Z`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    // Life-event borrower guides (src/content/life-event-mortgages.ts).
    ...[LIFE_EVENT_HUB_PATH, ...LIFE_EVENT_GUIDES.map(lifeEventGuidePath)].map((path) => ({
      url: `${origin}${path}`,
      lastModified: new Date(`${LIFE_EVENT_REVIEWED_ON}T00:00:00.000Z`),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    // City pages live in local-seo-sitemap.xml. ZIP pages here pass the indexation gate in
    // src/lib/zip-index.ts: 15 flagship ZIP codes, hand-written profiles and ZIP codes a paying loan
    // officer holds. Every other ZIP page is noindex and stays out, per the warning above.
    ...indexableZips().map((zip) => ({
      // Built by the same function as the page's canonical, so the two can never differ.
      url: zipCanonicalUrl(zip),
      lastModified: SEO_PLAN_LAST_MODIFIED,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    // The hand-translated Spanish versions (src/content/borrower-zip-pages-es.ts).
    ...SPANISH_ZIPS.map((zip) => ({
      url: spanishZipUrl(zip),
      lastModified: SPANISH_PAGES_LAST_MODIFIED,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    { url: `${origin}/topics`, lastModified: MARKETING_LAST_MODIFIED, changeFrequency: "weekly", priority: 0.8 },
    ...TOPIC_CLUSTERS.map((cluster) => ({
      url: `${origin}/topics/${cluster.slug}`,
      lastModified: ["exclusive-mortgage-leads", "ai-lead-automation"].includes(cluster.slug)
        ? ACQUISITION_PAGES_LAST_MODIFIED
        : MARKETING_LAST_MODIFIED,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...INDEXABLE_POSTS.map((post) => ({
      url: `${origin}/blog/${post.slug}`,
      lastModified: new Date(post.updated ?? post.date),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    // Migrated from ypnus.com's WordPress (docs/AWS_MIGRATION.md item 1) — real,
    // unique landing-page content, not the programmatic city/ZIP pages the
    // warning above is about.
    ...wpPageEntries(origin, "", WP_TOP_PAGES.filter((page) => !SITEMAP_EXCLUDED_TOP_SLUGS.has(page.slug))),
    // Top 100 metro mortgage markets (HMDA 2024), Nov 2026. Only pages that pass the uniqueness
    // check in src/content/metro-areas.ts are listed; the rest render with noindex.
    { url: `${origin}${METRO_AREA_HUB_PATH}`, lastModified: new Date(METRO_AREA_DATA_FETCHED_ON), changeFrequency: "monthly", priority: 0.7 },
    ...METRO_AREAS.filter(isMetroAreaIndexable).map((m) => ({
      url: `${origin}${metroAreaPath(m)}`,
      lastModified: METRO_PAGES_UPDATED_ON,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    // Homebuyer city market pages (pilot). Only pages that pass the uniqueness check are listed.
    { url: `${origin}${CITY_MARKET_HUB_PATH}`, lastModified: new Date(`${CITY_HMDA_FETCHED_ON}T00:00:00.000Z`), changeFrequency: "monthly", priority: 0.6 },
    ...CITY_MARKETS.filter(isCityMarketIndexable).map((c) => ({
      url: `${origin}${cityMarketPath(c)}`,
      lastModified: new Date(`${CITY_HMDA_FETCHED_ON}T00:00:00.000Z`),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...INDEXABLE_STATE_MARKETS.map((s) => ({ url: `${origin}${stateMarketPath(s)}`, lastModified: METRO_PAGES_UPDATED_ON, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...wpPageEntries(origin, "/markets", WP_MARKET_PAGES),
    ...wpPageEntries(origin, "/loan-types", WP_LOAN_TYPE_PAGES),
    ...wpPageEntries(origin, "/vs", WP_VS_PAGES),
    ...wpPageEntries(origin, "/platform", WP_PLATFORM_PAGES),
    ...wpPageEntries(origin, "/features", WP_FEATURES_SUBPAGES),
    ...wpPageEntries(origin, "/mlo-marketing", WP_MLO_MARKETING_PAGES),
    ...wpPageEntries(origin, "/territory", WP_TERRITORY_PAGES),
    { url: `${origin}/privacy-policy`, lastModified: LEGAL_PAGES_LAST_MODIFIED, changeFrequency: "yearly", priority: 0.3 },
    { url: `${origin}/terms-of-service`, lastModified: LEGAL_PAGES_LAST_MODIFIED, changeFrequency: "yearly", priority: 0.3 },
    { url: `${origin}/licensing-disclosures`, lastModified: LEGAL_PAGES_LAST_MODIFIED, changeFrequency: "yearly", priority: 0.3 },
    { url: `${origin}/accessibility-statement`, lastModified: LEGAL_PAGES_LAST_MODIFIED, changeFrequency: "yearly", priority: 0.3 },
    { url: `${origin}/sms-opt-in`, lastModified: SMS_OPT_IN_LAST_MODIFIED, changeFrequency: "yearly", priority: 0.3 },
  ];
}
