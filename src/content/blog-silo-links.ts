/**
 * Extra links shown under a blog post (see src/app/blog/[slug]/page.tsx). The blog is loan officer content, so
 * these point to loan officer pages only: the state and metro market pages and the plans. The borrower pages
 * (/mortgage-loans, /markets/city, /zip) are a different audience and never appear here.
 *
 * A state hub is linked only from a post that is about that state's market, not one that names the state in passing.
 */
export interface BlogExtraLink {
  href: string;
  label: string;
}

export interface BlogExtraLinks {
  heading: string;
  links: readonly BlogExtraLink[];
}

const CALIFORNIA: BlogExtraLink = { href: "/markets/california", label: "California loan officer markets" };
const FRESNO_METRO: BlogExtraLink = { href: "/markets/metro/fresno-ca", label: "Fresno mortgage market report" };
const PLANS: BlogExtraLink = { href: "/pricing", label: "YPN USA plans and pricing" };
const CHECK_ZIP: BlogExtraLink = { href: "/check-zip", label: "Check whether your ZIP code is open" };

const AI_ASSISTANTS = "/best-ai-assistants-for-loan-officers";
const CRMS = "/best-crm-for-loan-officers";
const LEADPOPS = "/leadpops-alternatives";
const ZILLOW = "/zillow-alternatives-for-loan-officers";

const COMPARE = "Compare your options";
const MARKETS = "Loan officer market reports";
const NEXT = "Next step for loan officers";

export const BLOG_EXTRA_LINKS: Readonly<Record<string, BlogExtraLinks>> = {
  // Comparison guides, linked from posts on the same subject. Every label is worded differently (blog-comparison-links.test.ts).
  "can-an-ai-chatbot-talk-to-mortgage-borrowers": {
    heading: COMPARE,
    links: [{ href: AI_ASSISTANTS, label: "AI assistants for loan officers, compared" }],
  },
  "mortgage-crm-vs-ai-assistant": {
    heading: COMPARE,
    links: [{ href: AI_ASSISTANTS, label: "Compare the best AI assistants for loan officers" }, { href: CRMS, label: "Compare the best CRMs for loan officers" }],
  },
  "how-ai-is-transforming-the-mortgage-industry": {
    heading: COMPARE,
    links: [{ href: AI_ASSISTANTS, label: "Which AI assistants loan officers can use today" }],
  },
  "crm-drip-workflows-for-mlo-follow-up": {
    heading: COMPARE,
    links: [{ href: CRMS, label: "Mortgage CRMs for loan officers, side by side" }],
  },
  "mortgage-crm-solo-loan-officer-vs-team": {
    heading: COMPARE,
    links: [{ href: CRMS, label: "Loan officer CRM comparison, with pros and cons" }],
  },
  "email-follow-up-sequences-for-loan-officers-with-templates": {
    heading: COMPARE,
    links: [{ href: CRMS, label: "CRMs that can run your follow-up emails" }],
  },
  "aged-mortgage-leads-roi-math-cadence-compliance": {
    heading: COMPARE,
    links: [{ href: CRMS, label: "Choosing a CRM to work older leads" }],
  },
  "how-mlos-can-build-automated-co-branded-landing-pages-for-local-realtors": {
    heading: COMPARE,
    links: [{ href: LEADPOPS, label: "LeadPops alternatives for mortgage landing pages" }],
  },
  "how-to-build-a-mortgage-lead-capture-page-no-designer-needed": {
    heading: COMPARE,
    links: [{ href: LEADPOPS, label: "Lead capture tools: LeadPops and its alternatives" }],
  },
  "facebook-lead-generation-for-mortgage-real-estate-professionals-the-2026-guide": {
    heading: COMPARE,
    links: [{ href: LEADPOPS, label: "Landing page tools for ad traffic: alternatives to LeadPops" }],
  },
  "9-mortgage-landing-page-examples-that-convert-and-why-they-work": {
    heading: COMPARE,
    links: [{ href: LEADPOPS, label: "Landing page builders loan officers compare with LeadPops" }],
  },
  "what-do-mortgage-leads-cost-pricing-benchmarks-by-source": {
    heading: COMPARE,
    links: [{ href: ZILLOW, label: "Alternatives to Zillow for mortgage leads" }],
  },
  "mortgage-lead-channels-ranked-for-2026": {
    heading: COMPARE,
    links: [{ href: ZILLOW, label: "Where loan officers get leads besides Zillow" }],
  },
  "how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook": {
    heading: COMPARE,
    links: [{ href: ZILLOW, label: "Zillow alternatives that build your own demand" }],
  },
  "10-proven-strategies-for-mortgage-loan-lead-generation-in-2026": {
    heading: COMPARE,
    links: [{ href: ZILLOW, label: "Compare Zillow with other mortgage lead sources" }],
  },
  // About Fresno County or the Central Valley: the California hub, and the Fresno report where it is not already linked.
  "what-to-check-before-buying-mortgage-leads-in-a-zip-code": { heading: MARKETS, links: [CALIFORNIA] },
  "how-many-mortgage-loan-officers-are-there": { heading: MARKETS, links: [CALIFORNIA] },
  "central-valley-financing-hub-fresno-visalia-dinuba": { heading: MARKETS, links: [CALIFORNIA] },
  "mortgage-lead-sources-by-loan-type": { heading: MARKETS, links: [CALIFORNIA, FRESNO_METRO] },
  // Name Fresno in an example but did not link its report.
  "how-to-look-up-a-loan-officers-production": { heading: MARKETS, links: [FRESNO_METRO] },
  "loan-officer-landing-page-checklist": { heading: MARKETS, links: [FRESNO_METRO, PLANS] },
  "mortgage-trigger-leads-how-they-work": { heading: MARKETS, links: [FRESNO_METRO] },
  // No link to plans in the body.
  "mortgage-marketing-ideas-for-loan-officers": { heading: NEXT, links: [PLANS, CHECK_ZIP] },
  "mlo-marketing-automation": { heading: NEXT, links: [PLANS, CHECK_ZIP] },
  "the-generative-engine-optimization-geo-playbook-for-2026": { heading: NEXT, links: [PLANS] },
  "automated-programmatic-lead-generation-loan-officers": { heading: NEXT, links: [PLANS] },
};
