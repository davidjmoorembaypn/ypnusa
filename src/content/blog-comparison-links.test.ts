import assert from "node:assert/strict";
import test from "node:test";
import { BLOG_EXTRA_LINKS } from "@/content/blog-silo-links";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";

const GUIDES = [
  "/best-ai-assistants-for-loan-officers",
  "/best-crm-for-loan-officers",
  "/leadpops-alternatives",
  "/zillow-alternatives-for-loan-officers",
];
const indexable = new Map(INDEXABLE_POSTS.map((p) => [p.slug, p]));

test("each comparison guide is linked from related indexable posts, with varied wording", () => {
  for (const guide of GUIDES) {
    const links = Object.entries(BLOG_EXTRA_LINKS).flatMap(([slug, e]) => e.links.filter((l) => l.href === guide).map((l) => ({ slug, label: l.label })));
    assert.ok(links.length >= 3, `${guide}: ${links.length} links`);
    assert.equal(new Set(links.map((l) => l.label.toLowerCase())).size, links.length, `${guide}: repeated wording`);
    for (const { slug } of links) {
      const post = indexable.get(slug);
      assert.ok(post, `${slug} is not an indexable post`);
      assert.ok(!post.html.includes(guide), `${slug} already links ${guide} in its body`);
    }
  }
});
