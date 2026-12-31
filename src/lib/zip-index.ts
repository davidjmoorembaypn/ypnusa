import { BORROWER_ZIP_PAGES } from "@/content/borrower-zip-pages";
import { SPANISH_ZIPS } from "@/content/borrower-zip-pages-es";
import { FLAGSHIP_ZIPS, flagshipZip } from "@/content/zip-flagship";
import { nearestZips, zipPlace, type ZipDistance } from "@/lib/geo/zip-geo";
import { LOCAL_SEO_PROFILES, LOCAL_SEO_PUBLIC_ORIGIN } from "@/lib/local-seo";
import { paidLedgerClaimedZips } from "@/lib/territory";

/**
 * The single indexation gate for /zip/<zip> pages. Metadata robots, the sitemap and internal
 * neighbor links all ask here, so they can never disagree.
 *
 * A ZIP code page is indexable only when the ZIP code is:
 *   (a) actively claimed by a paying loan officer in this app's ledger, or
 *   (b) one of the flagship ZIP codes (src/content/zip-flagship.ts), except an extra ZIP code in a
 *       city that already has one (sameCityAs), whose page was a near-copy of that city's, or
 *   (c) one with a hand-written local profile (src/lib/local-seo.ts), which were indexable before
 *       this gate existed and stay that way, or
 *   (d) one with a hand-written borrower page (src/content/borrower-zip-pages.ts), whose own local
 *       notes and FAQs keep it from being a near-copy of the city's other ZIP code pages.
 * Everything else renders "noindex, follow", stays out of the sitemap and is never linked from
 * another ZIP code page, so crawlers are not led through thousands of thin pages.
 */

export type ZipIndexReason = "claimed" | "flagship" | "profile" | "borrower";

const HANDWRITTEN_ZIPS = new Set(LOCAL_SEO_PROFILES.filter((p) => p.kind === "zip").map((p) => p.slug));
const BORROWER_ZIPS = new Set(BORROWER_ZIP_PAGES.map((p) => p.zip));

export function zipIndexReason(zip: string, claimed: ReadonlySet<string> = paidLedgerClaimedZips()): ZipIndexReason | null {
  if (!/^\d{5}$/.test(zip) || !zipPlace(zip)) return null;
  if (claimed.has(zip)) return "claimed";
  const flagship = flagshipZip(zip);
  if (flagship && !flagship.sameCityAs) return "flagship";
  if (HANDWRITTEN_ZIPS.has(zip)) return "profile";
  if (BORROWER_ZIPS.has(zip)) return "borrower";
  return null;
}

export function isZipIndexable(zip: string, claimed?: ReadonlySet<string>): boolean {
  return zipIndexReason(zip, claimed) !== null;
}

/** Every indexable ZIP code, sorted. This is exactly the set of /zip pages in the sitemap. */
export function indexableZips(claimed: ReadonlySet<string> = paidLedgerClaimedZips()): string[] {
  const all = new Set<string>([...FLAGSHIP_ZIPS.map((z) => z.zip), ...HANDWRITTEN_ZIPS, ...BORROWER_ZIPS, ...claimed]);
  return [...all].filter((zip) => zipIndexReason(zip, claimed) !== null).sort();
}

/**
 * The one origin every /zip URL is built on: page canonical, Open Graph, JSON-LD and the sitemap
 * entry. It is the same origin the hand-written local pages use, so the sitemap URL of a ZIP page
 * always equals that page's canonical, whatever LOCAL_SEO_PUBLIC_ORIGIN is set to.
 */
export const ZIP_PUBLIC_ORIGIN = LOCAL_SEO_PUBLIC_ORIGIN;

/** Self-referencing canonical: no query string, no UTM tags. */
export function zipCanonicalUrl(zip: string, origin: string = ZIP_PUBLIC_ORIGIN): string {
  return `${origin}/zip/${zip}`;
}

/** The Spanish page's own address. The two versions name each other with hreflang. */
export function spanishZipUrl(zip: string, origin: string = ZIP_PUBLIC_ORIGIN): string {
  return `${origin}/es/zip/${zip}`;
}

/** hreflang for a ZIP code that has both versions, the same on both pages. Undefined when only English exists. */
export function zipLanguages(zip: string): Record<string, string> | undefined {
  if (!SPANISH_ZIPS.includes(zip)) return undefined;
  return { "en-US": zipCanonicalUrl(zip), "es-US": spanishZipUrl(zip), "x-default": zipCanonicalUrl(zip) };
}

const NEIGHBOR_RADIUS_MILES = 60;

/**
 * The nearest ZIP codes whose pages are indexable, nearest first. Non-indexable neighbors are
 * left out on purpose, so no indexable page links to a noindex one.
 */
export function nearestIndexableZips(zip: string, limit = 5, claimed: ReadonlySet<string> = paidLedgerClaimedZips()): ZipDistance[] {
  // No candidate cap: a dense metro has far more than a few hundred ZIP codes inside 60 miles, and a
  // cap applied before the indexability filter would hide an indexable ZIP code that sits beyond it.
  return nearestZips(zip, Number.POSITIVE_INFINITY, NEIGHBOR_RADIUS_MILES)
    .filter((candidate) => zipIndexReason(candidate.zip, claimed) !== null)
    .slice(0, limit);
}
