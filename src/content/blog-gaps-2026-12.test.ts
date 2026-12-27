import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_BLOG_POSTS, getAnyBlogPost } from "@/content/blog-all";
import { CONSOLIDATED_POST_SLUGS } from "@/content/august-batch-consolidation";
import { GAP_POSTS, GAP_REWRITES, LOAN_OFFICER_LEADS_RANKED, MORTGAGE_LEAD_COMPANIES } from "@/content/blog-gaps-2026-12";
import { LIBRARY_GUIDES, START_HERE_GUIDES } from "@/content/library-guides";
import { WP_POSTS } from "@/content/wp-import";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";

const ALL = [...GAP_POSTS, ...GAP_REWRITES];
const indexable = new Set(INDEXABLE_POSTS.map((p) => p.slug));
const visible = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("topic gap posts", () => {
  it("each is the only post at its address; new ones are new and rewrites replace an imported post", () => {
    for (const post of ALL) {
      const same = ALL_BLOG_POSTS.filter((p) => p.slug === post.slug);
      assert.equal(same.length, 1, post.slug);
      assert.equal(same[0], post, post.slug);
      assert.ok(indexable.has(post.slug), post.slug);
    }
    for (const post of GAP_POSTS) assert.ok(!WP_POSTS.some((p) => p.slug === post.slug), post.slug);
    for (const post of GAP_REWRITES) assert.ok(WP_POSTS.some((p) => p.slug === post.slug), post.slug);
  });

  for (const post of ALL) {
    it(`${post.slug}: answer first, sourced, and inside search limits`, () => {
      assert.match(post.html, /^<p><strong>Short answer:<\/strong>/);
      assert.ok((post.metaTitle ?? "").length > 0 && (post.metaTitle ?? "").length <= 60, `metaTitle ${post.metaTitle?.length}`);
      assert.ok(post.description.length >= 100 && post.description.length <= 155, `description ${post.description.length}`);
      assert.ok((post.faq?.length ?? 0) >= 5);
      for (const item of post.faq ?? []) assert.ok(item.q.endsWith("?") && item.a.length > 40, item.q);
      const sources = post.html.slice(post.html.indexOf("<h2>Sources</h2>"));
      assert.ok([...sources.matchAll(/<a href="https:\/\/[^"]+"[^>]*rel="noopener nofollow"/g)].length >= 3);
      assert.match(post.closingHtml ?? "", /not a commitment to lend/);
    });

    it(`${post.slug}: brand and audience rules`, () => {
      const all = `${post.title} ${post.description} ${visible(post.html)} ${JSON.stringify(post.faq)} ${post.closingHtml}`;
      assert.doesNotMatch(all, /young professionals? networks?/i);
      assert.doesNotMatch(visible(all), /\bzip\b(?! code)/i, 'say "ZIP code"');
      assert.doesNotMatch(all, /NMLS\s*#|DRE\s*#/i, "no license number");
      assert.doesNotMatch(all, /guaranteed? (?:leads|rankings?|closings?)/i);
      assert.doesNotMatch(post.html, /<h1|<script|<img|style="/i);
      const links = [...post.html.matchAll(/href="\/blog\/([a-z0-9-]+)"/g)].map((m) => m[1]);
      assert.ok(links.length >= 3, `${links.length} links to other posts`);
      for (const slug of links) {
        assert.notEqual(slug, post.slug, "links to itself");
        assert.ok(indexable.has(slug) && !CONSOLIDATED_POST_SLUGS.has(slug), `${slug} is not a live post`);
      }
    });
  }

  it("keeps the wrapped table the cost calculator is placed after", () => {
    assert.match(LOAN_OFFICER_LEADS_RANKED.html, /<\/table>\s*<\/figure>/);
  });

  it("the company comparison says that YPN USA is ours and when the facts were read", () => {
    assert.match(MORTGAGE_LEAD_COMPANIES.html, /YPN USA publishes this page and is on the list/);
    assert.match(MORTGAGE_LEAD_COMPANIES.html, /read on December 26, 2026/);
    assert.match(MORTGAGE_LEAD_COMPANIES.html, /other companies still market there/);
  });

  it("answers the owner's eight questions word for word, one page each", () => {
    const owners: ReadonlyArray<readonly [string, string]> = [
      ["How much commission do loan officers make on a $500,000 loan?", "how-much-do-loan-officers-make-per-loan"],
      ["What is the best software for mortgage brokers?", "best-mortgage-broker-software"],
      ["How much does The Mortgage Office software cost?", "best-mortgage-broker-software"],
      ["How much does a mortgage lead cost?", "what-do-mortgage-leads-cost-pricing-benchmarks-by-source"],
      ["Is buying mortgage leads worth it?", "is-buying-mortgage-leads-worth-it"],
      ["How much does a mortgage broker make on a $300,000 loan?", "how-much-do-loan-officers-make-per-loan"],
      ["Is it worth paying for leads?", "is-buying-mortgage-leads-worth-it"],
      ["Where can I buy mortgage leads?", "how-to-evaluate-the-best-mortgage-lead-generation-companies"],
    ];
    for (const [q, slug] of owners) {
      const withQuestion = ALL_BLOG_POSTS.filter((p) => p.faq?.some((f) => f.q === q)).map((p) => p.slug);
      assert.deepEqual(withQuestion, [slug], q);
      assert.match(getAnyBlogPost(slug)?.closingHtml ?? "", /not a commitment to lend/, slug);
    }
  });

  it("the broker software page says which tool is ours and that nothing was tested", () => {
    const html = getAnyBlogPost("best-mortgage-broker-software")?.html ?? "";
    assert.match(html, /makes one of the tools on it/);
    assert.match(html, /we didn't test them/);
    assert.match(html, /never quotes or locks rates and never makes credit decisions/);
  });

  it("the posts folded into the ZIP code guide are out of every list", () => {
    for (const slug of ["exclusive-zip-territory-vs-shared-mortgage-leads", "how-mlos-capture-exclusive-ai-mortgage-leads"]) {
      assert.ok(CONSOLIDATED_POST_SLUGS.has(slug));
      assert.ok(!indexable.has(slug));
    }
  });

  it('every "Start here" link on /blog is a live post, listed once', () => {
    const hrefs = START_HERE_GUIDES.map((g) => g.href);
    assert.equal(new Set(hrefs).size, hrefs.length);
    for (const href of hrefs) {
      assert.ok(getAnyBlogPost(href.replace("/blog/", "")) && indexable.has(href.replace("/blog/", "")), href);
      assert.ok(!LIBRARY_GUIDES.some((g) => g.href === href), href);
    }
  });
});
