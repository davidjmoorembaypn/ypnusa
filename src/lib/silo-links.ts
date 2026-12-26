import { isHomeownerPath } from "@/lib/cta/next-steps";

/**
 * Audience silos (CLAUDE.md "strict audience silos"): loan officer pages and homeowner pages link
 * only within their own audience. A loan officer page may bridge to the ZIP code check or the
 * territory pages; a homeowner page never links to plans, Cerebro, features or other loan officer
 * pages. Imported HTML (blog posts, migrated pages) predates the rule, so its links are mapped here.
 */
export type Audience = "loan-officer" | "homeowner";

export function audienceOf(path: string): Audience {
  return isHomeownerPath(path) ? "homeowner" : "loan-officer";
}

const PROGRAM_TO_LEAD_TYPE: Readonly<Record<string, string>> = {
  fha: "/loan-types/fha-loan-leads",
  va: "/loan-types/va-loan-leads",
  conventional: "/loan-types/conventional-loan-leads",
  dscr: "/loan-types/dscr-loan-leads",
  heloc: "/loan-types/heloc-leads",
  refi: "/loan-types/refinance-leads",
  jumbo: "/loan-types/jumbo-loan-leads",
  "bank-statement": "/loan-types/investor-mortgage-leads",
};

const CITY_TO_TERRITORY: Readonly<Record<string, string>> = {
  "fresno-ca": "/territories/ca/fresno",
  "visalia-ca": "/territories/ca/visalia",
  "bakersfield-ca": "/territories/ca/bakersfield",
};

/** Paths that are always fine from any page: legal, about, contact, the home page and sign-in. */
const NEUTRAL = /^\/($|about|contact|privacy|terms|refund-policy|cancellation-policy|licensing-disclosures|accessibility-statement|editorial-policy|research-methodology|sms-opt-in|login|embed\/intake)/;

/**
 * Where a link on a page for `from` should point instead, or null to drop the link and keep its text.
 * Returns the href unchanged when it is allowed.
 */
export function siloSafeHref(href: string, from: Audience): string | null {
  const m = /^(?:https?:\/\/(?:www\.)?ypnus\.com)?(\/[^?#]*)?([?#].*)?$/.exec(href);
  if (!m || !m[1] || href.startsWith("//")) return href; // external, mailto, anchors: untouched
  const path = m[1].replace(/(.)\/+$/, "$1");
  if (NEUTRAL.test(path)) return href;
  const target = audienceOf(path);
  if (target === from) return href;
  if (from === "homeowner") return null;
  // A loan officer page pointing at a homeowner page: use the loan officer page on the same subject.
  const program = /^\/mortgage-loans\/([a-z-]+)$/.exec(path);
  if (program && PROGRAM_TO_LEAD_TYPE[program[1]]) return PROGRAM_TO_LEAD_TYPE[program[1]];
  if (path === "/mortgage-loans") return "/loan-types";
  if (path === "/mortgage-loans/life-events/inherited-home") return "/loan-types/probate-inherited-property-leads";
  if (/^\/self-employed-mortgage(\/|$)/.test(path)) return "/loan-types/investor-mortgage-leads";
  const zip = /^\/zip\/(\d{5})$/.exec(path);
  if (zip) return `/claim-territory?zip=${zip[1]}`;
  const city = /^\/markets\/city\/([a-z-]+)$/.exec(path);
  if (city) return CITY_TO_TERRITORY[city[1]] ?? "/territories";
  return null;
}

/** Rewrites every <a href> in `html` for a page whose audience is `from`; dropped links keep their text. */
export function rewriteCrossSiloLinks(html: string, from: Audience): string {
  return html.replace(/<a\b([^>]*?)\bhref=(["'])(.*?)\2([^>]*)>([\s\S]*?)<\/a>/gi, (whole, pre: string, q: string, href: string, post: string, text: string) => {
    const next = siloSafeHref(href.replace(/&amp;/g, "&"), from);
    if (next === null) return text;
    if (next === href.replace(/&amp;/g, "&")) return whole;
    return `<a${pre}href=${q}${next.replace(/&/g, "&amp;")}${q}${post}>${text}</a>`;
  });
}
