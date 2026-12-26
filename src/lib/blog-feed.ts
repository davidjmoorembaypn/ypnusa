import type { BlogPost } from "@/content/blog";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";
import { AUTHOR_NAME } from "@/lib/author";
import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * Summary-only Atom feed of the newest blog posts and the site's data pages and tools (served at /feed.xml, see src/app/feed.xml/route.ts).
 *
 * Only posts that are already indexable are listed: INDEXABLE_POSTS leaves out "external-image-for-post"
 * stubs, posts with under 400 characters of text, and slugs that redirect (consolidated posts). A post dated
 * in the future is a draft and stays out too. Entries carry a title, link, dates, author and summary and
 * never the post body, so the feed cannot stand in for the page. /feed.xml is not listed in the sitemap.
 */
export const FEED_PATH = "/feed.xml";
export const FEED_MAX_ENTRIES = 30;

/** XML 1.0 cannot carry most control characters, even escaped. */
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

export function escapeXml(value: string): string {
  return value
    .replace(INVALID_XML_CHARS, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function plainText(value: string): string {
  return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function isoOrNull(value: string | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** The newest posts that may be listed: indexable, already published, with a valid date. Newest first. */
export function feedPosts(
  posts: readonly BlogPost[] = INDEXABLE_POSTS,
  now: Date = new Date(),
  limit: number = FEED_MAX_ENTRIES,
): BlogPost[] {
  return posts
    .filter((post) => {
      const published = isoOrNull(post.date);
      return published !== null && Date.parse(published) <= now.getTime() && plainText(post.description).length > 0;
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, limit);
}

/** A data page or tool listed in the feed beside the posts (src/content/linkable-assets.ts). */
export interface FeedAsset {
  path: string;
  title: string;
  description: string;
  date: string;
  updated?: string;
}

export function buildAtomFeed(
  posts: readonly BlogPost[] = feedPosts(),
  origin: string = MARKETING_SITE_URL,
  now: Date = new Date(),
  assets: readonly FeedAsset[] = [],
): string {
  const items = [
    ...assets.filter((a) => Date.parse(a.date) <= now.getTime()),
    ...posts.map((post) => ({ path: `/blog/${post.slug}`, title: post.title, description: post.description, date: post.date, updated: post.updated })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const entries = items.map((item) => {
    const url = `${origin}${item.path}`;
    const published = isoOrNull(item.date) as string;
    const updated = isoOrNull(item.updated) ?? published;
    return (
      `<entry>` +
      `<title>${escapeXml(item.title)}</title>` +
      `<link href="${escapeXml(url)}"/>` +
      `<id>${escapeXml(url)}</id>` +
      `<published>${published}</published>` +
      `<updated>${updated}</updated>` +
      `<author><name>${escapeXml(AUTHOR_NAME)}</name></author>` +
      `<summary>${escapeXml(plainText(item.description))}</summary>` +
      `</entry>`
    );
  });
  const feedUpdated = items
    .map((item) => isoOrNull(item.updated) ?? isoOrNull(item.date) ?? "")
    .sort()
    .pop() || now.toISOString();
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<feed xmlns="http://www.w3.org/2005/Atom">` +
    `<title>YPN USA blog for loan officers</title>` +
    `<subtitle>Marketing technology guides from ${escapeXml(AUTHOR_NAME)}. Marketing technology only, not a commitment to lend.</subtitle>` +
    `<link href="${origin}${FEED_PATH}" rel="self" type="application/atom+xml"/>` +
    `<link href="${origin}/blog" rel="alternate" type="text/html"/>` +
    `<id>${origin}/blog</id>` +
    `<updated>${feedUpdated}</updated>` +
    `<author><name>${escapeXml(AUTHOR_NAME)}</name></author>` +
    entries.join("") +
    `</feed>`
  );
}
