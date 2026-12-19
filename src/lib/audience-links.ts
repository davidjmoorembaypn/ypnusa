import { LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import { LOCAL_SEO_PROFILES, getLocalSeoPath } from "@/lib/local-seo";

/**
 * The site has borrower city pages (/mortgage-broker/<city>) and loan officer market pages
 * (/loan-officers/<market>) for some of the same cities. These link each to the other, so a
 * loan officer who lands on the borrower page (or the reverse) finds the page written for them.
 */

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The loan officer market page for a city, if there is one. */
export function loanOfficerPathFor(city: string, stateCode: string): string | null {
  const market = LOAN_OFFICER_MARKETS.find((m) => same(m.city, city) && same(m.stateCode, stateCode));
  return market ? `/loan-officers/${market.slug}` : null;
}

/** The borrower city page for a city, if there is one. */
export function borrowerPathFor(city: string, stateCode: string): string | null {
  const profile = LOCAL_SEO_PROFILES.find((p) => p.kind === "city" && same(p.city, city) && same(p.stateCode, stateCode));
  return profile ? getLocalSeoPath(profile) : null;
}
