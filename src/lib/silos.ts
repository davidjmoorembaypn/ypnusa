import { BLOG_POSTS } from "@/content/blog";
import { PROGRAM_CONTENT } from "@/content/mortgage-programs";
import { BANK_STATEMENT_CALC_PATH, SHORT_TERM_RENTAL_CALC_PATH } from "@/content/niche-calculators";
import { BANK_STATEMENT_CONTENT, BANK_STATEMENT_PATH, SELF_EMPLOYED_HUB_PATH } from "@/content/self-employed-loans";
import { LOCAL_SEO_PROFILES, getLocalSeoPath } from "@/lib/local-seo";
import { PROGRAM_LIST } from "@/lib/programs";
import { WP_FEATURES_SUBPAGES, WP_LOAN_TYPE_PAGES, WP_MARKET_PAGES, WP_PLATFORM_PAGES, WP_TERRITORY_PAGES, WP_TOP_PAGES, WP_VS_PAGES } from "@/content/wp-import";
import { indexableZips } from "@/lib/zip-index";

/**
 * Single source of truth for the site's topical silos. Every indexable page belongs to exactly one
 * silo, links up to its pillar, and sideways to its siblings (see components/silo-nav.tsx), so search
 * engines see tightly related clusters instead of a flat web of pages.
 *
 * Only INDEXED pages belong here. Noindexed placeholders (/ai-platform, /mortgage-loans/tools,
 * /real-estate-leads) are deliberately excluded so no link equity flows into pages Google drops.
 */
export type SiloId = "mortgage" | "growth";

export interface SiloLink {
  label: string;
  href: string;
  group: string;
}

export interface Silo {
  id: SiloId;
  name: string;
  pillar: { label: string; href: string };
  links: () => SiloLink[];
}

const MORTGAGE_LINKS = (): SiloLink[] => [
  ...PROGRAM_LIST.map((program) => ({
    label: PROGRAM_CONTENT[program].label,
    href: `/mortgage-loans/${program.toLowerCase()}`,
    group: "Loan programs",
  })),
  { label: BANK_STATEMENT_CONTENT.label, href: BANK_STATEMENT_PATH, group: "Loan programs" },
  { label: "Self-employed and investor mortgages", href: SELF_EMPLOYED_HUB_PATH, group: "Local mortgage help" },
  ...LOCAL_SEO_PROFILES.filter((profile) => profile.kind === "city").map((profile) => ({
    label: `Home loans in ${profile.city}, ${profile.stateCode}`,
    href: getLocalSeoPath(profile),
    group: "Local mortgage help",
  })),
  { label: "Home Equity Snapshot", href: "/tools/equity", group: "Free tools" },
  { label: "Bank statement income calculator", href: BANK_STATEMENT_CALC_PATH, group: "Free tools" },
  { label: "Short-term rental calculator", href: SHORT_TERM_RENTAL_CALC_PATH, group: "Free tools" },
  { label: "Mortgage payment calculator", href: "/mortgage-payment-calculator", group: "Free tools" },
  { label: "Conforming loan limits by state", href: "/mortgage-loans/loan-limits", group: "Free tools" },
  { label: "City home loan markets", href: "/markets/city", group: "Local mortgage help" },
  // The ZIP code pages that are in search (flagship and hand-written; paid ZIP codes are added by the ledger at request time).
  ...indexableZips(new Set()).map((zip) => ({ label: `ZIP code ${zip} home loan guide`, href: `/zip/${zip}`, group: "ZIP code guides" })),
];

/** Migrated page titles carry a brand suffix or a sentence-long headline; nav links want a short label. */
const NAV_LABELS: Readonly<Record<string, string>> = {
  "Loan officer websites that capture leads while you close loans": "Loan officer websites",
  "A Digital Front Door for Every Borrower Conversation": "Borrower intake",
  "Lead Capture and Follow-Up That Works Alongside Your CRM": "Works with your CRM",
};
function navLabel(title: string): string {
  return NAV_LABELS[title] ?? title.replace(/\s*\|\s*YPN USA$/, "");
}

const GROWTH_LINKS = (): SiloLink[] => [
  { label: "Pricing", href: "/pricing", group: "Platform" },
  { label: "Cerebro AI assistant", href: "/cerebro", group: "Platform" },
  { label: "How it works", href: "/how-it-works", group: "Platform" },
  { label: "For teams", href: "/teams", group: "Platform" },
  { label: "Compare platforms", href: "/vs", group: "Platform" },
  ...WP_FEATURES_SUBPAGES.map((page) => ({ label: navLabel(page.title), href: `/features/${page.slug}`, group: "Feature details" })),
  ...WP_PLATFORM_PAGES.map((page) => ({ label: navLabel(page.title), href: `/platform/${page.slug}`, group: "Feature details" })),
  { label: "Free embeddable tools", href: "/embed", group: "Platform" },
  { label: "Free tools directory", href: "/tools/loan-officers", group: "Free tools" },
  { label: "Website SEO Checker", href: "/tools/website-seo-check", group: "Free tools" },
  { label: "Google Business Profile Optimizer", href: "/tools/gbp-optimizer", group: "Free tools" },
  { label: "Social Media Marketing Writer", href: "/tools/social-writer", group: "Free tools" },
  // Research, lead types, comparisons and market guides, so no loan officer page hangs off a single hub.
  { label: "Central Valley loan data research", href: "/research", group: "Research and reports" },
  { label: "Central Valley housing monitor", href: "/research/central-valley-housing-monitor", group: "Research and reports" },
  { label: "Mortgage denial rates by metro", href: "/research/mortgage-denial-rates", group: "Research and reports" },
  { label: "Quarterly mortgage demand report", href: "/reports/quarterly-mortgage-demand", group: "Research and reports" },
  { label: "Rate sheets for loan officers", href: "/rate-sheets", group: "Research and reports" },
  { label: "California loan officer territories", href: "/territories", group: "Research and reports" },
  { label: "Territory audit for teams", href: "/teams/territory-audit", group: "Research and reports" },
  { label: "Loan officer income calculator", href: "/tools/loan-officer-income-calculator", group: "Research and reports" },
  { label: "Book a consultation", href: "/consultation", group: "Research and reports" },
  { label: "Mortgage leads by loan type", href: "/loan-types", group: "Lead types" },
  ...WP_LOAN_TYPE_PAGES.map((page) => ({ label: navLabel(page.title), href: `/loan-types/${page.slug}`, group: "Lead types" })),
  ...WP_VS_PAGES.map((page) => ({ label: navLabel(page.title), href: `/vs/${page.slug}`, group: "Comparisons" })),
  ...WP_MARKET_PAGES.map((page) => ({ label: navLabel(page.title), href: `/markets/${page.slug}`, group: "Market guides" })),
  ...WP_TOP_PAGES.filter((page) => page.slug.endsWith("-mortgage-loan-officer")).map((page) => ({
    label: navLabel(page.title),
    href: `/${page.slug}`,
    group: "Market guides",
  })),
  ...WP_TERRITORY_PAGES.map((page) => ({ label: navLabel(page.title), href: `/territory/${page.slug}`, group: "Market guides" })),
  ...BLOG_POSTS.map((post) => ({ label: post.title, href: `/blog/${post.slug}`, group: "Guides" })),
];

export const SILOS: Record<SiloId, Silo> = {
  mortgage: {
    id: "mortgage",
    name: "Mortgage loans",
    pillar: { label: "All mortgage loan programs", href: "/mortgage-loans" },
    links: MORTGAGE_LINKS,
  },
  growth: {
    id: "growth",
    name: "Loan officer growth platform",
    pillar: { label: "YPN USA features", href: "/features" },
    links: GROWTH_LINKS,
  },
};
