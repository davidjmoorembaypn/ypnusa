import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_BLOG_POSTS } from "@/content/blog-all";
import { INDEXABLE_POSTS, isThinPost } from "@/lib/seo/clusters";
import { AUTHOR_NAME } from "@/lib/author";
import { BLOG_FEED_LIMIT, FEED_EXCLUDED_SLUGS, buildBlogFeed } from "@/lib/blog-feed";

const feed = buildBlogFeed(INDEXABLE_POSTS);
const locs = [...feed.matchAll(/<entry>\s*<id>([^<]+)<\/id>/g)].map((m) => m[1]);

describe("blog Atom feed", () => {
  it("lists the newest posts, no more than the limit", () => {
    assert.equal(locs.length, Math.min(BLOG_FEED_LIMIT, INDEXABLE_POSTS.length));
    assert.equal(locs[0], `https://ypnus.com/blog/${INDEXABLE_POSTS[0].slug}`);
  });

  it("leaves out thin, placeholder and redirecting posts", async () => {
    const indexable = new Set(INDEXABLE_POSTS.map((p) => p.slug));
    const left = ALL_BLOG_POSTS.filter((p) => !indexable.has(p.slug));
    assert.ok(left.length > 0);
    // The feed is built from INDEXABLE_POSTS, so none of these can reach it, even without the 30-post cap.
    const uncapped = buildBlogFeed(INDEXABLE_POSTS, "https://ypnus.com");
    for (const p of left) assert.ok(!uncapped.includes(`/blog/${p.slug}</id>`), p.slug);
    for (const p of INDEXABLE_POSTS) assert.ok(!isThinPost(p), p.slug);
    assert.ok(!feed.includes("external-image-for-post"));
    for (const slug of FEED_EXCLUDED_SLUGS) assert.ok(!uncapped.includes(`/blog/${slug}</id>`), slug);
    const { GET } = await import("@/app/feed.xml/route");
    const res = GET();
    assert.match(res.headers.get("content-type") ?? "", /^application\/atom\+xml/);
    assert.equal(await res.text(), feed);
  });

  it("names the founder as author and dates the feed by its newest post", () => {
    assert.ok(feed.includes(`<author><name>${AUTHOR_NAME}</name></author>`));
    assert.equal((feed.match(/<author>/g) ?? []).length, locs.length);
    const dates = [...feed.matchAll(/<updated>([^<]+)<\/updated>/g)].map((m) => m[1]);
    assert.equal(dates[0], [...dates.slice(1)].sort().at(-1));
  });

  it("is summary-only, escaped and well formed", () => {
    assert.ok(!feed.includes("<content"));
    const escaped = buildBlogFeed([{ ...INDEXABLE_POSTS[0], title: 'A & B <"c">', date: "2026-12-01" }]);
    assert.ok(escaped.includes("A &amp; B &lt;&quot;c&quot;&gt;"));
    assert.ok(escaped.includes("<published>2026-12-01T00:00:00Z</published>"));
    assert.equal((feed.match(/<entry>/g) ?? []).length, (feed.match(/<\/entry>/g) ?? []).length);
    assert.match(feed, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<feed xmlns="http:\/\/www.w3.org\/2005\/Atom">/);
  });
});
