import type { BlogPost } from "@/content/blog";
import { AUTHOR_NAME } from "@/lib/author";
import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * Summary-only Atom feed of the blog. Read-only: it lists the posts the blog index already lists
 * (INDEXABLE_POSTS leaves out thin and placeholder posts, which are noindex, and posts that redirect to a
 * stronger post) and carries no post body, so the feed never competes with the post itself.
 */
export const BLOG_FEED_PATH = "/feed.xml";
export const BLOG_FEED_LIMIT = 30;

/**
 * Posts whose audience is undecided (audit, 2026-12-20): written for borrowers but linking loan officer pages. They stay
 * out of the feed until the owner decides. The repo has no draft flag; thin, placeholder and redirecting posts are
 * already excluded by INDEXABLE_POSTS.
 */
export const FEED_EXCLUDED_SLUGS: ReadonlySet<string> = new Set(["va-loan-fresno-ca-zero-down-payment", "buyer-migration-housing-markets"]);

const xml = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A date-only ISO string means midnight UTC; Atom needs a full timestamp. */
const stamp = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : new Date(iso).toISOString());

export function buildBlogFeed(posts: readonly BlogPost[], origin: string = MARKETING_SITE_URL): string {
  const listed = posts
    .filter((p) => !FEED_EXCLUDED_SLUGS.has(p.slug))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, BLOG_FEED_LIMIT);
  const entries = listed.map((p) => {
    const url = `${origin}/blog/${p.slug}`;
    return `  <entry>
    <id>${xml(url)}</id>
    <title>${xml(p.title)}</title>
    <link rel="alternate" type="text/html" href="${xml(url)}"/>
    <published>${stamp(p.date)}</published>
    <updated>${stamp(p.updated ?? p.date)}</updated>
    <author><name>${xml(AUTHOR_NAME)}</name></author>
    <summary>${xml(p.description)}</summary>
  </entry>`;
  });
  // The feed's own timestamp is its newest entry's, so it only changes when a listed post does.
  const newest = listed.reduce((m, p) => ((p.updated ?? p.date) > m ? (p.updated ?? p.date) : m), "1970-01-01");
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${xml(origin)}/blog</id>
  <title>YPN USA Blog</title>
  <subtitle>Guides for loan officers from YPN USA. Marketing technology only, not a lender.</subtitle>
  <link rel="self" type="application/atom+xml" href="${xml(origin + BLOG_FEED_PATH)}"/>
  <link rel="alternate" type="text/html" href="${xml(origin)}/blog"/>
  <updated>${stamp(newest)}</updated>
${entries.join("\n")}
</feed>
`;
}
