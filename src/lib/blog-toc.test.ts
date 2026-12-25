import assert from "node:assert/strict";
import test from "node:test";
import { blogBodyHtml } from "@/lib/blog-images";
import { withSectionAnchors } from "@/lib/blog-toc";
import { pillarToc, PILLAR_POSTS } from "@/content/blog-pillars";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";

test("adds readable, unique ids and keeps the ones already there", () => {
  const { html, toc } = withSectionAnchors(
    '<h2>Loan officer&#8217;s guide &amp; FAQ</h2><h2 class="x">Same</h2><h2>Same</h2><h2 id="kept">Kept</h2><h2 style="color:#fff">Buy now</h2><h2>Related heading</h2>',
  );
  assert.deepEqual(toc, [
    { id: "loan-officers-guide-faq", text: "Loan officer’s guide & FAQ" },
    { id: "same", text: "Same" },
    { id: "same-2", text: "Same" },
    { id: "kept", text: "Kept" },
    { id: "related-heading-2", text: "Related heading" },
  ]);
  assert.ok(html.includes('<h2 id="same" class="x">Same</h2>') && html.includes('<h2 style="color:#fff">Buy now</h2>'));
});

test("shows no list for a post with fewer than three sections", () => {
  assert.deepEqual(withSectionAnchors("<h2>One</h2><h2>Two</h2>").toc, []);
});

test("pillar guides keep the same jump links as before", () => {
  for (const p of PILLAR_POSTS) assert.deepEqual(withSectionAnchors(p.html).toc, pillarToc(p.html), p.slug);
});

test("every jump link on every indexable post lands on exactly one heading", () => {
  let withList = 0;
  for (const post of INDEXABLE_POSTS) {
    const { html, toc } = withSectionAnchors(blogBodyHtml(post.html, true));
    if (toc.length) withList++;
    for (const { id, text } of toc) {
      assert.ok(text && !/[<>]|&#|&[a-z]+;/.test(text), `${post.slug}: ${text}`);
      assert.equal(html.split(`id="${id}"`).length - 1, 1, `${post.slug}#${id}`);
    }
  }
  assert.ok(withList >= INDEXABLE_POSTS.length - 3, `${withList} of ${INDEXABLE_POSTS.length}`);
});
