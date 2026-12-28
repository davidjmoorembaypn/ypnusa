/**
 * Long-form guides that live outside /blog (pages migrated from the WordPress site).
 * Listed on /blog and on their topic pillar so each sits within two clicks of home and
 * inside its silo. `cluster` is a topic cluster slug (src/lib/seo/clusters.ts).
 */
export interface LibraryGuide {
  label: string;
  href: string;
  cluster: string;
}

export const LIBRARY_GUIDES: readonly LibraryGuide[] = [
  {
    label: "Mortgage lead generation for loan officers: the complete guide",
    href: "/mlo-marketing/mortgage-lead-generation-for-loan-officers-the-complete-guide",
    cluster: "exclusive-mortgage-leads",
  },
  { label: "AI lead follow-up for loan officers", href: "/features/ai-lead-follow-up", cluster: "ai-lead-automation" },
  { label: "The 2026 AI mortgage marketing guide", href: "/best-ai-mortgage-marketing-2026", cluster: "ai-lead-automation" },
  { label: "Realtor co-marketing for loan officers", href: "/realtor-co-marketing", cluster: "realtor-referral-partnerships" },
  {
    label: "Local SEO strategies for mortgage leads in 2026",
    href: "/local-seo-strategies-for-mortgage-leads-in-2026",
    cluster: "local-seo-for-loan-officers",
  },
  {
    label: "2026 mortgage rate forecast and strategies for loan officers",
    href: "/2026-mortgage-rate-forecast-mlo-strategies",
    cluster: "loan-officer-marketing",
  },
  { label: "Mortgage marketing glossary", href: "/mlo-marketing/mortgage-marketing-glossary", cluster: "loan-officer-marketing" },
  { label: "All MLO marketing guides", href: "/mlo-marketing", cluster: "loan-officer-marketing" },
];

/** Main answers shown first on /blog, one per question. Google visits /blog daily, so a link here gets a page found. */
export const START_HERE_GUIDES: readonly { label: string; href: string }[] = [
  { label: "What are mortgage leads? Types, costs and rules", href: "/blog/what-are-mortgage-leads" },
  { label: "How to get mortgage leads without buying them", href: "/blog/how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook" },
  { label: "Loan officer leads: 9 sources ranked", href: "/blog/mortgage-lead-channels-ranked-for-2026" },
  { label: "Mortgage lead generation companies compared", href: "/blog/how-to-evaluate-the-best-mortgage-lead-generation-companies" },
  { label: "Where to get exclusive mortgage leads", href: "/blog/where-to-get-exclusive-mortgage-leads" },
  { label: "Exclusive ZIP codes vs shared leads: the full guide", href: "/blog/exclusive-zip-code-territories-vs-shared-mortgage-leads" },
  { label: "How much does a mortgage lead cost?", href: "/blog/what-do-mortgage-leads-cost-pricing-benchmarks-by-source" },
  { label: "Is buying mortgage leads worth it?", href: "/blog/is-buying-mortgage-leads-worth-it" },
  { label: "Mortgage broker leads: how brokers get clients", href: "/blog/mortgage-broker-leads" },
  { label: "Best software for mortgage brokers and what it costs", href: "/blog/best-mortgage-broker-software" },
  { label: "What loan officers and brokers make per loan", href: "/blog/how-much-do-loan-officers-make-per-loan" },
  { label: "What a 24/7 mortgage assistant does", href: "/blog/24-7-mortgage-assistant" },
  { label: "AI real estate leads: a guide for loan officers", href: "/blog/ai-real-estate-leads" },
  { label: "AI assistants for loan officers: the full guide", href: "/blog/agentic-ai-assistants-for-loan-officers" },
];

export function libraryGuidesFor(cluster: string): LibraryGuide[] {
  return LIBRARY_GUIDES.filter((g) => g.cluster === cluster);
}
