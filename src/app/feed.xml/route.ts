import { INDEXABLE_POSTS } from "@/lib/seo/clusters";
import { buildBlogFeed } from "@/lib/blog-feed";

export const dynamic = "force-static";

export function GET() {
  return new Response(buildBlogFeed(INDEXABLE_POSTS), {
    headers: {
      "content-type": "application/atom+xml; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
