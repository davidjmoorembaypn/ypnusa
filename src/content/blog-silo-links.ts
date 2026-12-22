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

const LANDING_PAGE_GUIDE = "/blog/9-mortgage-landing-page-examples-that-convert-and-why-they-work";
const REFERRAL_GUIDE = "/blog/how-to-get-realtor-referrals";

const RELATED = "Related guide";
const MARKETS = "Loan officer market reports";
const NEXT = "Next step for loan officers";

export const BLOG_EXTRA_LINKS: Readonly<Record<string, BlogExtraLinks>> = {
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
  // Related guides (blog to blog), added for Search Console queries sitting at positions 55 to 80. One target per topic.
  // Every label is different, and none repeats the target's own title. src/content/blog-anchor-links.test.ts checks this.
  "first-time-homebuyer-marketing-for-loan-officers-2": {
    heading: RELATED,
    links: [{ href: LANDING_PAGE_GUIDE, label: "A landing page template for first-time homebuyer campaigns" }],
  },
  "hyper-local-mortgage-marketing-how-to-target-high-intent-buyers-in-specific-neighborhoods": {
    heading: RELATED,
    links: [{ href: LANDING_PAGE_GUIDE, label: "Nine page layouts loan officers use to turn visitors into inquiries" }],
  },
  "how-to-create-local-homebuyer-market-snapshots-that-convert-cold-prospects": {
    heading: RELATED,
    links: [{ href: LANDING_PAGE_GUIDE, label: "Mortgage landing page examples, with a template" }],
  },
  "seo-article-writing-guide-for-better-rankings": {
    heading: RELATED,
    links: [{ href: LANDING_PAGE_GUIDE, label: "Where to send the traffic: landing page examples for loan officers" }],
  },
  "how-to-approach-a-realtor-as-a-loan-officer-without-getting-brushed-off": {
    heading: RELATED,
    links: [{ href: REFERRAL_GUIDE, label: "The full 7-step system for earning realtor referrals" }],
  },
  "linkedin-for-loan-officers-how-to-build-referral-partnerships": {
    heading: RELATED,
    links: [{ href: REFERRAL_GUIDE, label: "Beyond LinkedIn: a step-by-step system for realtor referrals" }],
  },
  "building-referral-partnerships-with-estate-and-probate-attorneys": {
    heading: RELATED,
    links: [{ href: REFERRAL_GUIDE, label: "Applying the same approach to realtor partners" }],
  },
  "5-ways-loan-officers-can-pitch-value-to-top-producing-real-estate-agents": {
    heading: RELATED,
    links: [{ href: REFERRAL_GUIDE, label: "From a first conversation to a repeatable referral process with realtors" }],
  },
};
