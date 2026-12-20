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
};
