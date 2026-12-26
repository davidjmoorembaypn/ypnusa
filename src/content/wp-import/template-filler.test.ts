import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { WP_POSTS, WP_TOP_PAGES } from "@/content/wp-import";
import postsData from "@/content/wp-import/posts.json";
import { TEMPLATE_MARKER, hasTemplateMarker, readingMinutes, stripTemplateFiller } from "@/content/wp-import/template-filler";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";

const RAW = new Map((postsData as { slug: string; html: string }[]).map((p) => [p.slug, p.html]));
const words = (html: string) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

describe("stripTemplateFiller", () => {
  const filler = `<!-- ypnus-depth-v1 --><div class="ypnus-depth-expand"><h2>${TEMPLATE_MARKER}</h2><div><p>Copied</p></div><p class="ypnus-depth-compliance"><em>Not a commitment to lend.</em></p></div>`;

  it("removes the copied block, nested divs included, and keeps the compliance line and what follows", () => {
    assert.equal(
      stripTemplateFiller(`<p>Own text</p>${filler}<p>After</p>`),
      '<p>Own text</p><p class="ypnus-depth-compliance"><em>Not a commitment to lend.</em></p><p>After</p>',
    );
  });

  it("keeps a block that was written for its own post", () => {
    const own = '<p>Own</p><div class="ypnus-depth-expand"><h2>How to ask for a review</h2><p>Text</p></div>';
    assert.equal(stripTemplateFiller(own), own);
  });

  it("leaves a block that never closes alone", () => {
    const broken = `<div class="ypnus-depth-expand"><h2>${TEMPLATE_MARKER}</h2>`;
    assert.equal(stripTemplateFiller(broken), broken);
  });

  it("removes the leftover numbered heading with its button", () => {
    const html =
      '<p>Text</p><h2 id="sec-conversion">3. Conversion Tech Stack &#038; Next Steps</h2>\n<div class="wp-block-buttons x">\n<div class="wp-block-button y"><a class="z" href="/contact/">Scale Your Pipeline Today With YPN USA →</a></div>\n</div>\n<p>End</p>';
    assert.equal(stripTemplateFiller(html), "<p>Text</p><p>End</p>");
  });
});

describe("imported posts after the clean-up", () => {
  it("no post, and none of the three cleaned pages, still carries the copied block", () => {
    assert.deepEqual(WP_POSTS.filter((p) => hasTemplateMarker(p.html) || p.html.includes("Conversion Tech Stack")).map((p) => p.slug), []);
    for (const slug of ["predictive-lead-gen", "mlo-growth-engine", "financing-mastery"]) {
      const page = WP_TOP_PAGES.find((p) => p.slug === slug);
      assert.ok(page && !hasTemplateMarker(page.html), slug);
    }
  });

  it("each shortened post keeps its own article, its compliance line and an honest reading time", () => {
    const shortened = WP_POSTS.filter((p) => RAW.get(p.slug) !== p.html);
    assert.ok(shortened.length > 50, `${shortened.length} posts shortened`);
    for (const p of shortened) {
      assert.ok(words(p.html) >= 150, `${p.slug}: ${words(p.html)} words left`);
      assert.equal(p.updated, "2026-12-26", p.slug);
      assert.equal(p.readingMinutes, readingMinutes(p.html), p.slug);
      if (hasTemplateMarker(RAW.get(p.slug) ?? "")) assert.match(p.html, /not a commitment to lend/i, p.slug);
    }
  });

  it("no long passage is repeated across many live posts", () => {
    const seen = new Map<string, number>();
    for (const p of INDEXABLE_POSTS) {
      const headings = new Set([...p.html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").trim()));
      for (const h of headings) seen.set(h, (seen.get(h) ?? 0) + 1);
    }
    for (const heading of ["Why this matters for mortgage loan officers right now", "30-day implementation checklist"]) {
      assert.ok((seen.get(heading) ?? 0) <= 1, `"${heading}" is on ${seen.get(heading)} posts`);
    }
  });
});
