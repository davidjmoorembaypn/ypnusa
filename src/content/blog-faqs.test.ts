import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { faqForSchema } from "@/content/blog";
import { ALL_BLOG_POSTS, BODY_FAQS, WRITTEN_FAQS } from "@/content/blog-all";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";
import { extractBodyFaq } from "@/lib/seo/body-faq";
import { visibleText } from "@/lib/seo/html-text";
import { faqJsonLd } from "@/lib/seo";

/** Kept out of every FAQ answer: prices, rates, promises, license numbers, review claims, links. */
const BANNED = /\$\s?\d|\d\s?%|\bpercent\b|\bAPR\b|interest rate|guarantee|\bpromise|\bensures?\b|predictable|risk-free|\bNMLS\b|\bDRE\b|\breview(ed|er)\b|https?:\/\/|<[a-z/]/i;
/** YPN USA is marketing technology, never the one lending. */
const LENDER_CLAIM = /YPN USA (is|as) (a|an|your) (lender|broker|bank)/i;

describe("blog post FAQs", () => {
  it("every indexable post emits FAQPage data", () => {
    const missing = INDEXABLE_POSTS.filter((p) => faqForSchema(p).length < 2).map((p) => p.slug);
    assert.deepEqual(missing, []);
  });

  it("every FAQ entry points at an indexable post that has no FAQ of its own", () => {
    const indexable = new Set(INDEXABLE_POSTS.map((p) => p.slug));
    for (const slug of [...Object.keys(WRITTEN_FAQS), ...Object.keys(BODY_FAQS)]) {
      assert.ok(indexable.has(slug), `${slug} is not an indexable post`);
    }
    for (const slug of Object.keys(WRITTEN_FAQS)) assert.ok(!BODY_FAQS[slug], `${slug} is in both FAQ files`);
  });

  it("body FAQ data matches the FAQ visible in the post, word for word", () => {
    for (const [slug, items] of Object.entries(BODY_FAQS)) {
      const post = ALL_BLOG_POSTS.find((p) => p.slug === slug);
      assert.ok(post, slug);
      assert.equal(post.faq, undefined, `${slug} must not render a second FAQ`);
      assert.deepEqual(post.schemaFaq, items);
      const text = visibleText(post.html);
      for (const { q, a } of items) {
        assert.ok(q.endsWith("?"), `${slug}: ${q}`);
        assert.ok(text.includes(q), `${slug}: question not visible: ${q}`);
        assert.ok(text.includes(a), `${slug}: answer not visible: ${q}`);
        assert.doesNotMatch(`${q} ${a}`, BANNED, `${slug}: ${q}`);
      }
    }
  });

  it("body FAQ data is up to date with the posts (rerun scripts/build-blog-body-faqs.ts)", () => {
    for (const [slug, items] of Object.entries(BODY_FAQS)) {
      const post = ALL_BLOG_POSTS.find((p) => p.slug === slug)!;
      assert.deepEqual(extractBodyFaq(post.html).kept, items, slug);
    }
  });

  it("written FAQs are short, specific and within the compliance rules", () => {
    for (const [slug, items] of Object.entries(WRITTEN_FAQS)) {
      const post = ALL_BLOG_POSTS.find((p) => p.slug === slug);
      assert.ok(post, slug);
      assert.deepEqual(post.faq, items, `${slug} renders its written FAQ`);
      assert.ok(items.length >= 3 && items.length <= 5, `${slug} has ${items.length} questions`);
      const visible = visibleText(post.html).toLowerCase();
      const seen = new Set<string>();
      for (const { q, a } of items) {
        assert.ok(q.endsWith("?"), `${slug}: ${q}`);
        assert.ok(!seen.has(q), `${slug}: duplicate question ${q}`);
        seen.add(q);
        assert.ok(!visible.includes(q.toLowerCase()), `${slug}: question already in the post: ${q}`);
        assert.ok(a.length >= 100 && a.length <= 460, `${slug}: answer length ${a.length}: ${q}`);
        assert.doesNotMatch(`${q} ${a}`, BANNED, `${slug}: ${q}`);
        assert.doesNotMatch(a, LENDER_CLAIM, `${slug}: ${q}`);
        assert.doesNotMatch(a, /\bthe (post|article|playbook)\b/i, `${slug}: answer should not narrate the post: ${q}`);
        if (/\bZIP\b/.test(a) && /\b(lock|locked|hold|held|claim)\b/i.test(a) && /YPN USA|paid plan|territory/i.test(a)) {
          assert.match(a, /held only after the first payment on a paid plan|YPN USA locks each ZIP code/i, `${slug}: ZIP hold rule: ${q}`);
        }
      }
    }
  });

  it("FAQPage JSON-LD is well formed for every post that has it", () => {
    for (const post of INDEXABLE_POSTS) {
      const faq = faqForSchema(post);
      if (!faq.length) continue;
      const ld = faqJsonLd(faq);
      assert.equal(ld["@type"], "FAQPage");
      assert.ok(ld.mainEntity.every((e) => e.name && e.acceptedAnswer.text), post.slug);
    }
  });
});
