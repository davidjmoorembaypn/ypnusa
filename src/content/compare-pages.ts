import { COMPARISON_GUIDES, ZILLOW_CO_MARKETING, type GuideOption } from "@/content/comparison-guides";

/**
 * Head-to-head comparison pages at /compare/<slug>. Do not add more without real, sourced content
 * behind both entries.
 *
 * Every statement about another company comes from the matching entry in comparison-guides.ts,
 * where each claim has a source and a "checked" date. Nothing here adds a new claim about a
 * competitor: page copy written in this file only describes YPN USA, or repeats what those entries
 * and their sources say.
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
  /** Who each one fits, in two or three plain sentences. Shown first. */
  verdict?: string;
  intro: string;
  /** Shown under the intro when the search term differs from the product's real name. */
  searchNote?: string;
  /** The guide whose sourced entries this page reads. */
  guideSlug: string;
  competitorId: string;
  /** The sourced entry itself, when it is not one of the guide's own options. */
  competitor?: GuideOption;
  /** Extra table rows. `theirs` may only repeat what the entry's sources say, or NOT_STATED. */
  rows?: { label: string; theirs: string; ours: string }[];
  datePublished: string;
  dateModified: string;
  faq: { q: string; a: string }[];
  related: { label: string; href: string }[];
}

const PUBLISHED = "2026-11-19";
const HEAD_TO_HEAD_PUBLISHED = "2026-11-30";
const YPN_VS_UPDATED = "2026-12-19";

const NOT_STATED = "Not stated on the pages we read.";
const OUR_TERRITORY = "One YPN USA loan officer per ZIP code, locked at your first payment. Exclusivity applies within YPN USA.";
const OUR_COMMITMENT = "Monthly plans, a free plan, and a 15-day trial on paid plans.";
const OUR_ANSWERS = "Cerebro, our AI, answers borrower questions at any hour and passes the conversation to you. It never quotes or locks rates or makes credit decisions.";
const OUR_CALCULATOR = "A free payment calculator you can put on your own website.";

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
    slug: "ypn-usa-vs-lendingtree",
    path: "/compare/ypn-usa-vs-lendingtree",
    title: "YPN USA vs LendingTree: Your ZIP code or Shared Leads",
    description:
      "LendingTree matches each borrower with up to five lenders. YPN USA gives you one ZIP code and an AI for borrowers. Price, sharing and who each fits.",
    h1: "YPN USA vs LendingTree: your own ZIP code or shared leads?",
    eyebrow: "Marketplace leads vs one loan officer per ZIP code",
    verdict:
      "Choose LendingTree if you want borrower volume now and have the speed and budget to compete with up to four other lenders for each one. Choose YPN USA if you would rather build local demand under your own name at a flat monthly price, and can give it time to grow.",
    intro:
      "A side-by-side look at LendingTree and YPN USA for licensed mortgage loan officers: where the borrowers come from, whether you share them, and what it costs. Every statement about LendingTree comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "zillow-alternatives-for-loan-officers",
    competitorId: "lendingtree",
    rows: [
      { label: "Territory", theirs: "Up to five matched lenders receive each borrower's information.", ours: OUR_TERRITORY },
      { label: "Answering borrowers", theirs: "LendingTree sends you the borrower; follow-up is yours.", ours: OUR_ANSWERS },
      { label: "Client calculator", theirs: NOT_STATED, ours: OUR_CALCULATOR },
    ],
    datePublished: PUBLISHED,
    dateModified: YPN_VS_UPDATED,
    faq: [
      {
        q: "How many lenders get the same LendingTree borrower?",
        a: "LendingTree's FAQ says it searches its lender database for up to five lenders that most closely match the borrower's request, and shares the borrower's information with the lenders they are matched with.",
      },
      {
        q: "What does a LendingTree mortgage lead cost?",
        a: "LendingTree does not publish a price. HousingWire reports about $30 to $100 per lead. Your cost depends on your filters and market, so ask LendingTree for a quote.",
      },
      SHARED_FAQ[1],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "Zillow alternatives for loan officers (full roundup)", href: "/zillow-alternatives-for-loan-officers" },
      { label: "Exclusive mortgage leads explained", href: "/topics/exclusive-mortgage-leads" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
  {
    slug: "ypn-usa-vs-zillow-premier-agent-lenders",
    path: "/compare/ypn-usa-vs-zillow-premier-agent-lenders",
    title: "YPN USA vs Zillow Premier Agent for Lenders (2026)",
    description:
      "Zillow co-marketing puts you beside a Premier Agent. YPN USA gives you your own local page and ZIP code. How each works, what you pay and who each fits.",
    h1: "YPN USA vs Zillow Premier Agent co-marketing for lenders",
    eyebrow: "Advertising beside an agent vs your own local demand",
    verdict:
      "Choose Zillow co-marketing if you already have a Premier Agent partner with steady Zillow traffic and are glad to share the ad cost. Choose YPN USA if you want borrowers to find you directly, without needing an agent's invitation.",
    intro:
      "A side-by-side look at Zillow's co-marketing program for lenders and YPN USA, for licensed mortgage loan officers: how you get in, who the borrower sees, and what you pay for. Every statement about Zillow comes from the sources listed on this page, each checked on the date shown.",
    searchNote:
      "Premier Agent is Zillow's program for real estate agents. Loan officers take part through co-marketing, when an agent invites them. Zillow also sells leads to lenders through its separate mortgage marketplace, covered in our Zillow alternatives guide.",
    guideSlug: "zillow-alternatives-for-loan-officers",
    competitorId: ZILLOW_CO_MARKETING.id,
    competitor: ZILLOW_CO_MARKETING,
    rows: [
      { label: "How you join", theirs: "A Premier Agent invites you from their co-marketing page.", ours: "Open a free account yourself. No agent needed." },
      { label: "Territory", theirs: "Follows the agent's advertising. An agent can co-market with up to five lenders.", ours: OUR_TERRITORY },
      { label: "Answering borrowers", theirs: "Zillow sends you the shopper's contact details; follow-up is yours.", ours: OUR_ANSWERS },
      { label: "Client calculator", theirs: NOT_STATED, ours: OUR_CALCULATOR },
    ],
    datePublished: YPN_VS_UPDATED,
    dateModified: YPN_VS_UPDATED,
    faq: [
      {
        q: "Can a loan officer join Zillow Premier Agent?",
        a: "Premier Agent itself is for real estate agents. A loan officer can advertise beside one through co-marketing, which starts when the agent sends an invitation and you confirm it.",
      },
      {
        q: "Is Zillow co-marketing a referral arrangement?",
        a: "Zillow says no. The lender pays Zillow to appear in advertising next to the agent, and Zillow says lenders and agents may not refer business to each other within the program. Zillow's own FAQ points to the federal rules known as RESPA, so check with your compliance team before you join.",
      },
      SHARED_FAQ[0],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "Zillow alternatives for loan officers (full roundup)", href: "/zillow-alternatives-for-loan-officers" },
      { label: "Zillow Flex and loan officers", href: "/vs/zillow-flex" },
      { label: "Getting Realtor referral partners", href: "/topics/realtor-referral-partnerships" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
  {
    slug: "ypn-usa-vs-free-rate-update",
    path: "/compare/ypn-usa-vs-free-rate-update",
    title: "YPN USA vs FreeRateUpdate: Local Demand or Paid Leads",
    description:
      "FreeRateUpdate sells mortgage leads one at a time with no minimum. YPN USA is a flat monthly price for your own ZIP code. Cost, sharing and who each fits.",
    h1: "YPN USA vs FreeRateUpdate: build demand or buy leads?",
    eyebrow: "Pay per lead vs a flat monthly price",
    verdict:
      "Choose FreeRateUpdate if you want to test bought leads with no contract and no minimum. Choose YPN USA if you want a fixed monthly cost and borrowers who come in under your own name, and you can wait for local visibility to build.",
    intro:
      "A side-by-side look at FreeRateUpdate and YPN USA for licensed mortgage loan officers: what you buy, how you pay and who the borrower hears from. Every statement about FreeRateUpdate comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "zillow-alternatives-for-loan-officers",
    competitorId: "freerateupdate",
    rows: [
      { label: "Territory", theirs: "Its mortgage leads page does not say whether a lead also goes to other lenders.", ours: OUR_TERRITORY },
      { label: "Commitment", theirs: "None, with no minimum order.", ours: OUR_COMMITMENT },
      { label: "Answering borrowers", theirs: "Leads arrive by email or in your CRM, or as live phone transfers. Follow-up is yours.", ours: OUR_ANSWERS },
      { label: "Client calculator", theirs: NOT_STATED, ours: OUR_CALCULATOR },
    ],
    datePublished: YPN_VS_UPDATED,
    dateModified: YPN_VS_UPDATED,
    faq: [
      {
        q: "Are FreeRateUpdate leads exclusive?",
        a: "Its mortgage leads page does not say either way. Before you fund an account, ask how many lenders receive each lead and get the answer in writing.",
      },
      {
        q: "Does FreeRateUpdate have a minimum?",
        a: "No. It says there is no commitment, no minimum order and no minimum deposit, and that you can ask for any unused balance back. It does not publish a price per lead.",
      },
      SHARED_FAQ[0],
      SHARED_FAQ[1],
    ],
    related: [
      { label: "Zillow alternatives for loan officers (full roundup)", href: "/zillow-alternatives-for-loan-officers" },
      { label: "YPN USA vs LendingTree", href: "/compare/ypn-usa-vs-lendingtree" },
      { label: "All YPN USA comparisons", href: "/compare" },
    ],
  },
  {
    slug: "ypn-usa-vs-jungo-crm",
    path: "/compare/ypn-usa-vs-jungo-crm",
    title: "YPN USA vs Jungo CRM for Loan Officers (2026)",
    description:
      "Jungo is a mortgage CRM on Salesforce for the contacts you have. YPN USA brings in local borrowers and answers them. Prices, contracts and who each fits.",
    h1: "YPN USA vs Jungo CRM",
    eyebrow: "Finding new borrowers vs managing the ones you have",
    verdict:
      "Choose Jungo if your team works in Salesforce and you need a pipeline and partner tools for contacts you already have. Choose YPN USA if your gap is new local borrowers and someone to answer them after hours. They do different jobs, and some loan officers will want both.",
    intro:
      "A side-by-side look at Jungo and YPN USA for licensed mortgage loan officers: what each one does, what it costs and how long you commit. Both publish prices. Every statement about Jungo comes from the sources listed on this page, each checked on the date shown.",
    guideSlug: "best-crm-for-loan-officers",
    competitorId: "jungo",
    rows: [
      { label: "Territory", theirs: NOT_STATED, ours: OUR_TERRITORY },
      { label: "Commitment", theirs: "Annual contract with a minimum of one year, plus a one-time setup fee.", ours: OUR_COMMITMENT },
      { label: "Answering borrowers", theirs: "We did not find an AI assistant for borrowers on the pages we read.", ours: OUR_ANSWERS },
      { label: "Client calculator", theirs: NOT_STATED, ours: OUR_CALCULATOR },
    ],
    datePublished: YPN_VS_UPDATED,
    dateModified: YPN_VS_UPDATED,
    faq: [
      {
        q: "How much does Jungo cost?",
        a: "Jungo lists Jungo Lite at $96 and Jungo Bundle at $125 per user a month billed annually, or $119 and $149 billed monthly, plus a one-time setup fee of $249 to $299. It says all contracts are annual with a minimum of one year.",
      },
      {
        q: "Does YPN USA replace Jungo?",
        a: "No. YPN USA is not a CRM. It works on bringing in new local borrowers, and Jungo manages the contacts you have, so the two can run side by side.",
      },
      SHARED_FAQ[1],
      SHARED_FAQ[2],
    ],
    related: [
      { label: "Best CRM for loan officers (full roundup)", href: "/best-crm-for-loan-officers" },
      { label: "YPN USA vs BNTouch", href: "/vs/bntouch" },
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
  const competitor = page.competitor ?? all.find((o) => o.id === page.competitorId && !o.isYpn);
  const ours = all.find((o) => o.isYpn);
  if (!competitor || !ours) throw new Error(`compare page ${page.slug}: missing option ${page.competitorId} or the YPN USA entry`);
  return { page, competitor, ours, columns: guide.columns };
}
