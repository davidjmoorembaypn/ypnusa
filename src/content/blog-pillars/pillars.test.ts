import assert from "node:assert/strict";
import test from "node:test";
import { ALL_BLOG_POSTS, getAnyBlogPost } from "@/content/blog-all";
import { PILLAR_POSTS, getParentPillar, pillarToc, pillarWordCount } from "@/content/blog-pillars";
import { getCluster, isThinPost } from "@/lib/seo/clusters";
import { blogImageFor } from "@/lib/blog-images";
import postsData from "@/content/blog-images/posts.json";

const POST_PHOTOS = postsData as Record<string, string>;
const DISCLAIMER = "Marketing technology only &mdash; not a commitment to lend.";
const HOMEOWNER_PATHS = /href="\/(mortgage-loans|markets\/city|zip|calculators)(\/|")/;

test("every pillar is a long, server-rendered post with search fields that fit", () => {
  for (const p of PILLAR_POSTS) {
    assert.equal(getAnyBlogPost(p.slug), p, `${p.slug} is not in ALL_BLOG_POSTS`);
    assert.ok(!isThinPost(p));
    assert.ok(pillarWordCount(p.html) >= 2000, `${p.slug}: ${pillarWordCount(p.html)} words`);
    assert.ok((p.metaTitle ?? p.title).length <= 60, `${p.slug}: title ${(p.metaTitle ?? p.title).length} chars`);
    assert.ok(p.description.length <= 155, `${p.slug}: description ${p.description.length} chars`);
    assert.ok(getCluster(p.cluster ?? ""), `${p.slug}: unknown cluster`);
    assert.ok(p.html.includes(DISCLAIMER) && (p.closingHtml ?? "").includes(DISCLAIMER), `${p.slug}: disclaimer`);
    assert.ok((p.faq?.length ?? 0) >= 5, `${p.slug}: FAQ`);
    assert.ok(POST_PHOTOS[p.slug] && blogImageFor(p.slug), `${p.slug}: needs its own header photo`);
  }
});

test("every pillar section has a unique anchor for the table of contents", () => {
  for (const p of PILLAR_POSTS) {
    const h2s = p.html.match(/<h2[\s>]/g) ?? [];
    const toc = pillarToc(p.html);
    assert.ok(toc.length >= 8, `${p.slug}: ${toc.length} sections`);
    assert.equal(toc.length, h2s.length, `${p.slug}: an h2 without an id`);
    assert.equal(new Set(toc.map((t) => t.id)).size, toc.length, `${p.slug}: duplicate id`);
  }
});

test("pillars follow the brand and audience rules", () => {
  for (const p of PILLAR_POSTS) {
    const all = `${p.title} ${p.description} ${p.html} ${p.closingHtml} ${JSON.stringify(p.faq)}`;
    assert.doesNotMatch(all, /young professionals? networks?/i, p.slug);
    const text = all.replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(text, /\bzip\b(?! code)/i, `${p.slug}: say "ZIP code"`);
    assert.doesNotMatch(all, /<h1|<script|<img|style="/i, p.slug);
    assert.doesNotMatch(text, /reviewed by (david|the author|our)/i, `${p.slug}: no review claim`);
    assert.doesNotMatch(p.html, HOMEOWNER_PATHS, `${p.slug}: links a homeowner page`);
    const internal = [...p.html.matchAll(/href="(\/[^"#]*)/g)].map((m) => m[1]);
    assert.ok(internal.length >= 8, `${p.slug}: ${internal.length} internal links`);
    for (const href of internal.filter((h) => h.startsWith("/blog/"))) {
      assert.ok(getAnyBlogPost(href.slice(6)), `${p.slug} links a missing post ${href}`);
    }
  }
});

test("each child post exists and belongs to one pillar only", () => {
  const seen = new Map<string, string>();
  for (const p of PILLAR_POSTS) {
    for (const child of p.children) {
      assert.ok(!PILLAR_POSTS.some((q) => q.slug === child), `${child} is itself a pillar`);
      const post = ALL_BLOG_POSTS.find((b) => b.slug === child);
      assert.ok(post && !isThinPost(post), `${p.slug}: child ${child} missing`);
      assert.ok(!seen.has(child), `${child} is under both ${seen.get(child)} and ${p.slug}`);
      seen.set(child, p.slug);
      assert.equal(getParentPillar(child), p);
    }
  }
});
