import assert from "node:assert/strict";
import test from "node:test";
import { ALL_BLOG_POSTS, getAnyBlogPost } from "@/content/blog-all";
import { COMPLIANCE_FIX_POSTS, TEXT_MESSAGE_MARKETING, TRIGGER_LEADS } from "@/content/blog-compliance-fixes-2026-12";
import { PILLAR_MARKETING_COMPLIANCE as PILLAR } from "@/content/blog-pillars/mortgage-marketing-compliance-guide-for-loan-officers";
import { getParentPillar } from "@/content/blog-pillars";
import { WP_POSTS } from "@/content/wp-import";
import { INDEXABLE_POSTS } from "@/lib/seo/clusters";

const PRIMARY = /^https:\/\/(www\.congress\.gov|www\.law\.cornell\.edu|www\.ecfr\.gov|www\.consumerfinance\.gov|consumer\.ftc\.gov|media\.ca11\.uscourts\.gov)\//;
const everything = (p: (typeof COMPLIANCE_FIX_POSTS)[number]) => `${p.title} ${p.description} ${p.html} ${p.closingHtml} ${JSON.stringify(p.faq)}`;

for (const post of COMPLIANCE_FIX_POSTS) {
  test(`${post.slug}: replaces the imported post at the same URL, under the compliance pillar`, () => {
    assert.ok(WP_POSTS.some((p) => p.slug === post.slug));
    const live = ALL_BLOG_POSTS.filter((p) => p.slug === post.slug);
    assert.equal(live.length, 1);
    assert.equal(live[0].html, post.html);
    assert.ok(INDEXABLE_POSTS.some((p) => p.slug === post.slug));
    assert.equal(getParentPillar(post.slug), PILLAR);
    assert.ok(post.html.includes(`href="/blog/${PILLAR.slug}"`), "links up to the pillar in the text");
    assert.ok(post.title.length <= 60 && post.description.length <= 155);
  });

  test(`${post.slug}: cites primary sources only and carries the not-legal-advice framing`, () => {
    const external = [...post.html.matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]);
    assert.ok(external.length >= 6);
    for (const url of external) assert.match(url, PRIMARY);
    assert.match(post.html, /Nothing here is legal, tax, credit or rate advice/);
    for (const [, slug] of post.html.matchAll(/href="\/blog\/([a-z0-9-]+)"/g)) {
      assert.ok(getAnyBlogPost(slug) && INDEXABLE_POSTS.some((p) => p.slug === slug), slug);
    }
  });

  test(`${post.slug}: no statistics, license numbers or review claims`, () => {
    const text = everything(post).replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(text, /\d\s?(%|percent)|NMLS #|\bDRE\b|reviewed by|testimonial/i);
    assert.doesNotMatch(text, /\bzip\b(?! code)/i);
  });
}

test("TCPA amounts match the statute and the pillar", () => {
  assert.match(PILLAR.html, /actual loss or \$500 per violation/);
  for (const post of COMPLIANCE_FIX_POSTS) {
    const text = everything(post);
    assert.match(text, /actual loss or \$500 per violation/);
    assert.match(text, /up to three times/);
    // The only other figure is the myth the texting post corrects.
    const amounts = new Set(text.match(/\$[\d,]+/g));
    amounts.delete("$500");
    assert.deepEqual([...amounts], post === TEXT_MESSAGE_MARKETING ? ["$1,500"] : []);
    assert.doesNotMatch(text, /1500 dollars/);
  }
  assert.match(TEXT_MESSAGE_MARKETING.html, /That is not what the law says/);
});

test("the trigger lead post states the restriction and drops the vacated consent rule", () => {
  const text = everything(TRIGGER_LEADS);
  assert.doesNotMatch(text, /practice is legal|consent rule, effective/i);
  assert.match(text, /never took effect/);
  for (const path of ["documented authorization", "originator of", "servicer of", "bank or credit union"]) assert.ok(text.includes(path), path);
});
