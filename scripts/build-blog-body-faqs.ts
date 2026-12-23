/**
 * Builds src/content/blog-body-faqs.json: for each indexable blog post whose body already shows an
 * FAQ section but carries no FAQPage data, the questions and answers copied word for word from that
 * visible section, so the post can emit FAQPage JSON-LD (BlogPost.schemaFaq) without showing a
 * second FAQ. Run: npx tsx scripts/build-blog-body-faqs.ts
 *
 * A question is kept only if its answer is free of the things the site's compliance rules keep out
 * of structured data (see shouldSkip): prices, rates, promises, license numbers, review claims.
 * Leaving a question out of the schema is always safe; the visible FAQ is not changed.
 */
import { writeFileSync } from "node:fs";
import { BODY_FAQ_MIN, extractBodyFaq } from "@/lib/seo/body-faq";
import { ALL_BLOG_POSTS, BODY_FAQS, WRITTEN_FAQS } from "@/content/blog-all";
import { isThinPost } from "@/lib/seo/clusters";
import { CONSOLIDATED_POST_SLUGS } from "@/content/august-batch-consolidation";

const out: Record<string, { q: string; a: string }[]> = {};
const report: string[] = [];
for (const post of ALL_BLOG_POSTS) {
  if (isThinPost(post) || CONSOLIDATED_POST_SLUGS.has(post.slug)) continue;
  // Skip posts with FAQ data of their own; posts that only have it from this file are rebuilt.
  if (WRITTEN_FAQS[post.slug] || post.faq?.length) continue;
  if (post.schemaFaq?.length && !BODY_FAQS[post.slug]) continue;
  const { kept, skipped } = extractBodyFaq(post.html);
  report.push(`${post.slug}: kept ${kept.length}, skipped ${skipped.length}`);
  if (kept.length >= BODY_FAQ_MIN) out[post.slug] = kept;
}
writeFileSync("src/content/blog-body-faqs.json", `${JSON.stringify(out, null, 2)}\n`);
console.log(report.join("\n"));
console.log(`posts with body FAQ schema: ${Object.keys(out).length}`);
