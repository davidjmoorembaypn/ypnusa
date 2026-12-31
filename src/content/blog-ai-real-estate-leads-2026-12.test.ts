import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, it } from "node:test";
import { AI_REAL_ESTATE_LEADS as post } from "@/content/blog-ai-real-estate-leads-2026-12";
import { ALL_BLOG_POSTS } from "@/content/blog-all";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";

describe("AI real estate leads post", () => {
  const indexable = new Set(INDEXABLE_POSTS.map((p) => p.slug));

  it("is live once and inside search limits", () => {
    assert.equal(ALL_BLOG_POSTS.filter((p) => p.slug === post.slug).length, 1);
    assert.ok(indexable.has(post.slug));
    assert.ok((post.metaTitle ?? "").length <= 60);
    assert.ok(post.description.length >= 100 && post.description.length <= 155, String(post.description.length));
  });

  it("links to live posts, and is linked from other posts", () => {
    const links = [...post.html.matchAll(/href="\/blog\/([a-z0-9-]+)"/g)].map((m) => m[1]);
    assert.ok(links.length >= 8);
    for (const slug of links) assert.ok(indexable.has(slug) && slug !== post.slug, slug);
    assert.ok(ALL_BLOG_POSTS.filter((p) => p.html.includes(`href="/blog/${post.slug}"`)).length >= 2);
  });

  it("has a heading for every jump link and the diagram file it shows", () => {
    for (const [, id] of post.html.matchAll(/href="#([a-z-]+)"/g)) assert.ok(post.html.includes(`<h2 id="${id}">`), id);
    const img = /<img src="([^"]+)" width="\d+" height="\d+"[^>]* alt="[^"]+"/.exec(post.html);
    assert.ok(img && existsSync(`public${img[1]}`));
  });

  it("keeps the brand and legal wording accurate", () => {
    const all = `${post.html} ${JSON.stringify(post.faq)} ${post.closingHtml}`;
    assert.doesNotMatch(all, /NMLS\s*#|DRE\s*#|2,000\+/i);
    assert.doesNotMatch(all.replace(/<[^>]+>/g, " "), /\bzip\b(?! codes?)/i);
    assert.doesNotMatch(all, /banned credit bureaus|can no longer sell/i);
    assert.match(all, /never quotes or locks rates and never makes credit decisions/);
    assert.match(post.closingHtml ?? "", /not a commitment to lend/);
  });
});
