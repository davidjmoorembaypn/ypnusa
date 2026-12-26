import { LINKABLE_ASSETS } from "@/content/linkable-assets";
import { buildAtomFeed } from "@/lib/blog-feed";

export const dynamic = "force-static";

/**
 * Summary-only Atom feed of the newest indexable blog posts plus the data pages and tools. Static and read-only, like
 * local-seo-sitemap.xml. What is listed, and why, is explained in src/lib/blog-feed.ts.
 */
export function GET() {
  return new Response(buildAtomFeed(undefined, undefined, undefined, LINKABLE_ASSETS), {
    headers: {
      "content-type": "application/atom+xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
