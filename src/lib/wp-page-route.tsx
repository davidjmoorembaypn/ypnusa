import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { getWpPage, type WpImportedPage } from "@/content/wp-import";
import { WpImportedPageView } from "@/components/wp-imported-page";

type Params = { params: Promise<{ slug: string }> };

/**
 * Imported top-level pages that only make sense after a checkout (payment received,
 * checkout cancelled). They stay reachable for buyers but out of search results.
 */
const NOINDEX_TOP_SLUGS: ReadonlySet<string> = new Set(["welcome", "thank-you", "checkout-cancel"]);

/**
 * Factory for a [slug] route section backed by WordPress-migrated content
 * (see src/content/wp-import/index.ts). Each app/<section>/[slug]/page.tsx
 * is just:
 *
 *   const route = makeWpSectionRoute(WP_MARKET_PAGES, "/markets");
 *   export const generateStaticParams = route.generateStaticParams;
 *   export const generateMetadata = route.generateMetadata;
 *   export default route.Page;
 */
export function makeWpSectionRoute(list: readonly WpImportedPage[], sectionPath: string) {
  function generateStaticParams() {
    return list.map((p) => ({ slug: p.slug }));
  }

  async function generateMetadata({ params }: Params): Promise<Metadata> {
    const { slug } = await params;
    const page = getWpPage(list, slug);
    if (!page) return {};
    const origin = MARKETING_SITE_URL;
    const metadata = marketingMetadata({
      title: page.seoTitle ?? page.title,
      absoluteTitle: Boolean(page.seoTitle && /YPN USA/.test(page.seoTitle)),
      description: page.description,
      path: `${sectionPath}/${slug}`,
      origin,
    });
    return sectionPath === "" && NOINDEX_TOP_SLUGS.has(slug) ? { ...metadata, robots: { index: false, follow: true } } : metadata;
  }

  async function Page({ params }: Params) {
    const { slug } = await params;
    const page = getWpPage(list, slug);
    if (!page) notFound();
    const origin = MARKETING_SITE_URL;
    return (
      <WpImportedPageView page={page} path={`${sectionPath}/${slug}`} sectionPath={sectionPath} origin={origin} />
    );
  }

  return { generateStaticParams, generateMetadata, Page };
}
