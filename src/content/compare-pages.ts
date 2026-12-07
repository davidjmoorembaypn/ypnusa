import { COMPARISON_GUIDES, type GuideOption } from "@/content/comparison-guides";

/**
 * Head-to-head comparison pages at /compare/<slug>. Do not add more without real, sourced content
 * behind both entries.
 *
 * Every statement about another company comes from the matching entry in comparison-guides.ts,
 * where each claim has a source and a "checked" date. Nothing here adds a new claim about a
 * competitor: page copy written in this file only describes YPN USA or points at those entries.
 * Same writing rules as the guides: no em or en dashes, say "ZIP code", titles 60 characters or
 * fewer, descriptions 155 or fewer.
 */

export interface ComparePage {
  slug: string;
  path: string;
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  intro: string;
  /** Shown under the intro when the search term differs from the product's real name. */
  searchNote?: string;
  /** The guide whose sourced entries this page reads. */
  guideSlug: string;
  competitorId: string;
  datePublished: string;
  dateModified: string;
  faq: { q: string; a: string }[];
  related: { label: string; href: string }[];
}

const PUBLISHED = "2026-11-19";
const HEAD_TO_HEAD_PUBLISHED = "2026-11-30";

const SHARED_FAQ = [
  {
    q: "Is YPN USA a lead marketplace?",
    a: "No. YPN USA provides marketing technology and ZIP code territories to licensed mortgage loan officers. It does not make loans, and it does not resell the same borrower inquiry to several loan officers. No results or lead volume are guaranteed.",
  },
  {
    q: "Does an exclusive ZIP code mean no other lender can market there?",
    a: "No. Exclusivity applies within YPN USA: each ZIP code goes to one YPN USA loan officer at a time, and borrower inquiries from YPN USA pages for that ZIP code route to that loan officer. Other lenders and marketplaces can still advertise in the same area.",
  },
  {
    q: "How do I check whether my ZIP code is open?",
    a: "Use the ZIP code checker on this page. Checking is free and does not reserve the ZIP code. It locks at your first payment on a paid plan.",
  },
];

export const COMPARE_PAGES: readonly ComparePage[] = [
  {
    slug: "lendingtree-vs-exclusive-zip-mortgage-leads",
    path: "/compare/lendingtree-vs-exclusive-zip-mortgage-leads",
    title: "LendingTree vs Exclusive ZIP code Mortgage Leads | YPN USA",
    description:
      "LendingTree's lender marketplace next to an exclusive ZIP code on YPN USA: where borrowers come from, whether you share them, price and who each one fits.",
    h1: "LendingTree vs exclusive ZIP code mortgage leads",
    eyebrow: "Marketplace leads vs one loan officer per ZIP code",
    intro:
      "A side-by-side look at LendingTree and YPN USA for licensed mortgage loan officers: where the borrowers come from, whether you share them, and what it costs. Every statement about LendingTree comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "zillow-alternatives-for-loan-officers",
    competitorId: "lendingtree",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    faq: SHARED_FAQ,
    related: [
      { label: "Zillow alternatives for loan officers (full roundup)", href: "/zillow-alternatives-for-loan-officers" },
      { label: "Exclusive mortgage leads explained", href: "/topics/exclusive-mortgage-leads" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
  {
    slug: "homebot-vs-cerebro-ai",
    path: "/compare/homebot-vs-cerebro-ai",
    title: "Homebot vs Cerebro AI for Loan Officers | YPN USA",
    description:
      "Homebot next to Cerebro, YPN USA's AI assistant for loan officers: what each one does, who it talks to, price and which loan officers each one fits.",
    h1: "Homebot vs Cerebro AI",
    eyebrow: "Two different jobs for a loan officer",
    intro:
      "A side-by-side look at Homebot and Cerebro, the AI assistant from YPN USA, for licensed mortgage loan officers: what each one does, who it talks to, and what it costs. Every statement about Homebot comes from the sources listed on this page, each checked on the date shown. Many loan officers use tools like these together, not one in place of the other.",
    guideSlug: "best-ai-assistants-for-loan-officers",
    competitorId: "homebot",
    datePublished: PUBLISHED,
    dateModified: PUBLISHED,
    faq: [
      {
        q: "Does Cerebro replace my CRM or my client-retention tool?",
        a: "No. Cerebro answers and qualifies borrowers on your YPN USA pages and helps you inside your dashboard. It assists you as the licensed loan officer and does not replace you or the other tools you rely on.",
      },
      SHARED_FAQ[1],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "Best AI assistants for loan officers (full roundup)", href: "/best-ai-assistants-for-loan-officers" },
      { label: "What Cerebro does today", href: "/cerebro" },
    ],
  },
  {
    slug: "lenderhomepage-vs-ypn-usa",
    path: "/compare/lenderhomepage-vs-ypn-usa",
    title: "LenderHomePage vs YPN USA for Loan Officers (2026)",
    description:
      "LenderHomePage next to YPN USA for loan officers: websites and funnels vs local demand and Cerebro, published prices, contract terms and who each fits.",
    h1: "LenderHomePage vs YPN USA",
    eyebrow: "A mortgage website platform vs local demand you own",
    intro:
      "A side-by-side look at LenderHomePage and YPN USA for licensed mortgage loan officers: what each one gives you, what it costs and which loan officers it fits. Both publish prices, so you can compare them before any sales call. Every statement about LenderHomePage comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "leadpops-alternatives",
    competitorId: "lenderhomepage",
    datePublished: HEAD_TO_HEAD_PUBLISHED,
    dateModified: HEAD_TO_HEAD_PUBLISHED,
    faq: [
      {
        q: "Can I use LenderHomePage and YPN USA together?",
        a: "Yes. They do different jobs. A website platform gives you a site and forms; YPN USA gives you a local page for your ZIP code, Cerebro to answer and qualify borrowers on it, and a ZIP code no other YPN USA loan officer can claim. Check your company's marketing policy before adding any outside tool.",
      },
      {
        q: "Does YPN USA include a website?",
        a: "The Growth plan ($199 a month) and Exclusive plan ($299 a month) include a portable loan officer website. Every plan, the free one included, gives you Cerebro on your YPN USA pages.",
      },
      SHARED_FAQ[0],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "LeadPops alternatives (full roundup)", href: "/leadpops-alternatives" },
      { label: "What Cerebro does today", href: "/cerebro" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
  {
    slug: "shape-crm-vs-ypn-usa",
    path: "/compare/shape-crm-vs-ypn-usa",
    title: "Shape CRM vs YPN USA for Loan Officers (2026)",
    description:
      "Shape's AI CRM next to YPN USA for mortgage loan officers: AI calling and texting vs local demand and Cerebro, how each is priced and who each one fits.",
    h1: "Shape CRM vs YPN USA",
    eyebrow: "An AI CRM vs local demand you own",
    intro:
      "A side-by-side look at Shape and YPN USA for licensed mortgage loan officers: what each one does, how it is priced and which loan officers it fits. Shape is a CRM; YPN USA is not, and it can run next to the CRM you already use. Every statement about Shape comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "best-crm-for-loan-officers",
    competitorId: "shape",
    datePublished: HEAD_TO_HEAD_PUBLISHED,
    dateModified: HEAD_TO_HEAD_PUBLISHED,
    faq: [
      {
        q: "Is YPN USA a CRM?",
        a: "No. YPN USA brings borrowers in through your local pages and Cerebro, then hands them to you. Paid plans include calendar booking and mirror leads to the CRM you already use, so it can sit next to a CRM such as Shape rather than replace it.",
      },
      {
        q: "Can I see YPN USA prices before talking to anyone?",
        a: "Yes. The Free plan is $0 with no card. Pro is $99 a month, Growth $199 and Exclusive $299, each with one ZIP code and a 15-day free trial, all listed on the pricing page.",
      },
      SHARED_FAQ[1],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "Best CRM for loan officers (full roundup)", href: "/best-crm-for-loan-officers" },
      { label: "Best AI assistants for loan officers", href: "/best-ai-assistants-for-loan-officers" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
  {
    slug: "surefire-crm-vs-ypn-usa",
    path: "/compare/surefire-crm-vs-ypn-usa",
    title: "Surefire CRM vs YPN USA for Loan Officers (2026)",
    description:
      "Surefire CRM from ICE next to YPN USA for loan officers: automated client marketing vs new local demand and Cerebro, pricing and who each fits.",
    h1: "Surefire CRM vs YPN USA",
    eyebrow: "Marketing to your clients vs finding new ones",
    intro:
      "A side-by-side look at Surefire and YPN USA for licensed mortgage loan officers: what each one does, how you buy it and which loan officers it fits. Surefire markets to borrowers and partners you already have; YPN USA helps new borrowers in your ZIP code find you. Every statement about Surefire comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "best-crm-for-loan-officers",
    competitorId: "surefire",
    datePublished: HEAD_TO_HEAD_PUBLISHED,
    dateModified: HEAD_TO_HEAD_PUBLISHED,
    faq: [
      {
        q: "My company already uses Surefire. Do I need YPN USA?",
        a: "Only if you want more new borrowers in your own market. YPN USA does not replace your company's CRM; paid plans mirror leads to the CRM you use. Check your company's marketing policy before adding any outside tool.",
      },
      SHARED_FAQ[0],
      SHARED_FAQ[1],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "Best CRM for loan officers (full roundup)", href: "/best-crm-for-loan-officers" },
      { label: "What Cerebro does today", href: "/cerebro" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
];

export function getComparePage(slug: string): ComparePage | undefined {
  return COMPARE_PAGES.find((p) => p.slug === slug);
}

export interface ResolvedComparePage {
  page: ComparePage;
  competitor: GuideOption;
  ours: GuideOption;
  columns: { key: string; label: string }[];
}

/** Joins a page to its two sourced entries. Throws if either is missing, so a typo fails the build. */
export function resolveComparePage(page: ComparePage): ResolvedComparePage {
  const guide = COMPARISON_GUIDES.find((g) => g.slug === page.guideSlug);
  if (!guide) throw new Error(`compare page ${page.slug}: no guide ${page.guideSlug}`);
  const all = guide.baseline ? [guide.baseline, ...guide.options] : guide.options;
  const competitor = all.find((o) => o.id === page.competitorId && !o.isYpn);
  const ours = all.find((o) => o.isYpn);
  if (!competitor || !ours) throw new Error(`compare page ${page.slug}: missing option ${page.competitorId} or the YPN USA entry`);
  return { page, competitor, ours, columns: guide.columns };
}
