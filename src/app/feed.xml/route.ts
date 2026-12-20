import { buildAtomFeed } from "@/lib/blog-feed";

export const dynamic = "force-static";

/**
 * Summary-only Atom feed of the newest indexable blog posts. Static and read-only, like
 * local-seo-sitemap.xml. What is listed, and why, is explained in src/lib/blog-feed.ts.
 */
export function GET() {
  return new Response(buildAtomFeed(), {
    headers: {
      "content-type": "application/atom+xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
