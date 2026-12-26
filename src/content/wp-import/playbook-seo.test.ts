import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { faqForSchema } from "@/content/blog";
import { ALL_BLOG_POSTS } from "@/content/blog-all";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";
import { faqJsonLd } from "@/lib/seo";

const SLUG = "how-to-get-mortgage-leads-without-buying-them-a-loan-officers-2026-playbook";
const post = ALL_BLOG_POSTS.find((p) => p.slug === SLUG);

describe("'how to get mortgage leads without buying them' playbook post", () => {
  it("exists and stays indexable", () => {
    assert.ok(post);
    assert.ok(INDEXABLE_POSTS.some((p) => p.slug === SLUG));
  });

  it("has an SEO title Google will not truncate (<= 60 characters) that keeps the topic", () => {
    assert.ok(post?.metaTitle);
    assert.ok(post.metaTitle.length <= 60, `metaTitle is ${post.metaTitle.length} characters`);
    assert.match(post.metaTitle, /mortgage leads without buying/i);
    assert.match(post.metaTitle, /2026/);
  });

  it("emits FAQPage JSON-LD for the FAQ rendered under the post", () => {
    assert.ok(post);
    const faq = faqForSchema(post);
    assert.ok(faq.length >= 5);
    assert.deepEqual(faq, post.faq, "the schema is built from the FAQ readers see");
    for (const { q, a } of faq) assert.ok(q.endsWith("?") && a.length > 40, q);
    const ld = faqJsonLd(faq);
    assert.equal(ld["@type"], "FAQPage");
    assert.equal(ld.mainEntity.length, faq.length);
  });

  it("has one FAQ only: none is left inside the body", () => {
    assert.ok(post);
    assert.doesNotMatch(post.html, /<h[23][^>]*>\s*(?:FAQ|Frequently asked)/i);
    assert.equal(post.schemaFaq, undefined);
  });
});

describe("faqForSchema", () => {
  it("prefers the rendered faq, then the body FAQ, else nothing", () => {
    assert.deepEqual(faqForSchema({ faq: [{ q: "a?", a: "b" }], schemaFaq: [{ q: "c?", a: "d" }] }), [{ q: "a?", a: "b" }]);
    assert.deepEqual(faqForSchema({ schemaFaq: [{ q: "c?", a: "d" }] }), [{ q: "c?", a: "d" }]);
    assert.deepEqual(faqForSchema({}), []);
  });
});
