import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { BlogPost } from "@/content/blog";
import { CONSOLIDATED_POST_SLUGS } from "@/content/august-batch-consolidation";
import { AUTHOR_NAME } from "@/lib/author";
import { FEED_MAX_ENTRIES, FEED_PATH, buildAtomFeed, escapeXml, feedPosts } from "@/lib/blog-feed";
import { GET } from "@/app/feed.xml/route";
import sitemap from "@/app/sitemap";

const post = (over: Partial<BlogPost>): BlogPost => ({
  slug: "a-post",
  title: "A post",
  description: "A short summary.",
  date: "2026-11-01",
  author: AUTHOR_NAME,
  readingMinutes: 3,
  html: "<p>" + "x".repeat(500) + "</p>",
  ...over,
});

test("escapeXml escapes the five markup characters and drops characters XML cannot carry", () => {
  assert.equal(escapeXml(`<a href="x">Tom & 'Jerry'</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;");
  assert.equal(escapeXml("bad\u0000\u0008\u000Bchars"), "badchars");
  assert.equal(escapeXml("tab\tand\nnewline stay"), "tab\tand\nnewline stay");
});

test("feed entries are summary only, escaped, canonical and signed by the founder", () => {
  const xml = buildAtomFeed(
    [post({ slug: "tom-and-jerry", title: "Tom & <Jerry>", description: "<b>Loan</b> officers & \"leads\"", updated: "2026-11-05" })],
    "https://ypnus.com",
    new Date("2026-12-01"),
  );
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?><feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom">/);
  assert.match(xml, /<title>Tom &amp; &lt;Jerry&gt;<\/title>/);
  assert.match(xml, /<link href="https:\/\/ypnus\.com\/blog\/tom-and-jerry"\/>/);
  assert.match(xml, /<published>2026-11-01T00:00:00\.000Z<\/published><updated>2026-11-05T00:00:00\.000Z<\/updated>/);
  assert.match(xml, new RegExp(`<author><name>${AUTHOR_NAME}</name></author>`));
  assert.match(xml, /<summary>Loan officers &amp; &quot;leads&quot;<\/summary>/);
  assert.doesNotMatch(xml, /<content/, "never the post body");
  assert.doesNotMatch(xml, /x{50}/, "the post html stays out");
});

test("future dated drafts, empty summaries and bad dates are left out; newest first; capped at 30", () => {
  const now = new Date("2026-12-01");
  const posts = [
    post({ slug: "old", date: "2026-01-01" }),
    post({ slug: "draft", date: "2027-01-01" }),
    post({ slug: "no-summary", description: "  " }),
    post({ slug: "bad-date", date: "not a date" }),
    post({ slug: "new", date: "2026-11-30" }),
  ];
  assert.deepEqual(feedPosts(posts, now).map((p) => p.slug), ["new", "old"]);
  const many = Array.from({ length: 45 }, (_, i) => post({ slug: `p${i}`, date: `2026-10-${String((i % 28) + 1).padStart(2, "0")}` }));
  assert.equal(feedPosts(many, now).length, FEED_MAX_ENTRIES);
});

test("the live feed only lists indexable posts: no stubs, no thin posts, no redirecting slugs", () => {
  const listed = feedPosts();
  assert.ok(listed.length > 0 && listed.length <= FEED_MAX_ENTRIES);
  for (const p of listed) {
    assert.doesNotMatch(p.slug, /^external-image-for-post/i);
    assert.ok(!CONSOLIDATED_POST_SLUGS.has(p.slug), `${p.slug} redirects`);
    assert.ok(p.html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().length >= 400, `${p.slug} is thin`);
  }
  const dates = listed.map((p) => Date.parse(p.date));
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
});

test("/feed.xml is served as cached Atom and stays out of the sitemap", async () => {
  const res = GET();
  assert.equal(res.headers.get("content-type"), "application/atom+xml; charset=utf-8");
  assert.match(res.headers.get("cache-control") ?? "", /max-age=3600/);
  const body = await res.text();
  assert.match(body, /<link href="https:\/\/ypnus\.com\/feed\.xml" rel="self" type="application\/atom\+xml"\/>/);
  assert.equal(FEED_PATH, "/feed.xml");
  const urls = (await sitemap()).map((entry) => entry.url);
  assert.ok(!urls.some((u) => u.includes("feed.xml")));
});

test("the blog index and every post advertise the feed", () => {
  for (const file of ["src/app/blog/page.tsx", "src/app/blog/[slug]/page.tsx"]) {
    assert.match(readFileSync(file, "utf8"), /types: \{ "application\/atom\+xml": FEED_PATH \}/, file);
  }
});
