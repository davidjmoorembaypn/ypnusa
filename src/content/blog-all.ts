import { BLOG_POSTS, type BlogPost } from "@/content/blog";
import { PLAN_POSTS } from "@/content/blog-plan-2026-11";
import { ANSWER_POSTS } from "@/content/blog-answers-2026-11";
import { PREDICTIVE_ANALYTICS_PROBATE_MORTGAGE } from "@/content/blog-probate-analytics-2026-12";
import { GAP_POSTS, GAP_REWRITES } from "@/content/blog-gaps-2026-12";
import { AI_REAL_ESTATE_LEADS } from "@/content/blog-ai-real-estate-leads-2026-12";
import { REWRITTEN_POSTS } from "@/content/blog-rewrites-2026-11";
import { WP_POSTS } from "@/content/wp-import";
import { BLOG_SEO_TITLES } from "@/content/blog-seo-titles";
import { PILLAR_POSTS } from "@/content/blog-pillars";
import bodyFaqsData from "@/content/blog-body-faqs.json";
import writtenFaqsData from "@/content/blog-written-faqs.json";

type FaqItems = ReadonlyArray<{ q: string; a: string }>;
/** FAQs already visible in an imported post's body, copied word for word (scripts/build-blog-body-faqs.ts). */
export const BODY_FAQS: Readonly<Record<string, FaqItems>> = bodyFaqsData;
/** FAQs written for posts whose body has no FAQ of their own (rendered under the post). */
export const WRITTEN_FAQS: Readonly<Record<string, FaqItems>> = writtenFaqsData;

/**
 * Native hand-written posts plus the ~171 canonical posts migrated from
 * ypnus.com's WordPress (see src/content/wp-import/index.ts). Slugs don't
 * collide between the two sources (checked at build time by the export
 * script); if that ever changes, the native post wins.
 */
const NATIVE_POSTS: readonly BlogPost[] = [...PILLAR_POSTS, PREDICTIVE_ANALYTICS_PROBATE_MORTGAGE, AI_REAL_ESTATE_LEADS, ...GAP_POSTS, ...ANSWER_POSTS, ...GAP_REWRITES, ...REWRITTEN_POSTS, ...PLAN_POSTS, ...BLOG_POSTS];

/** Gives a post with a too-long headline a short search-result title (see blog-seo-titles.ts). */
function withSeoTitle(post: BlogPost): BlogPost {
  const seoTitle = BLOG_SEO_TITLES[post.slug];
  return post.metaTitle || !seoTitle ? post : { ...post, metaTitle: seoTitle };
}

/**
 * Gives a post with no FAQ data one: a written FAQ shown under the post, or, when the body already
 * shows an FAQ, FAQPage data for that visible FAQ (schemaFaq). A post's own faq/schemaFaq wins.
 */
function withFaq(post: BlogPost): BlogPost {
  if (post.faq?.length || post.schemaFaq?.length) return post;
  const written = WRITTEN_FAQS[post.slug];
  if (written?.length) return { ...post, faq: written };
  const body = BODY_FAQS[post.slug];
  return body?.length ? { ...post, schemaFaq: body } : post;
}

export const ALL_BLOG_POSTS: readonly BlogPost[] = [
  ...NATIVE_POSTS,
  ...WP_POSTS.filter((wp) => !NATIVE_POSTS.some((native) => native.slug === wp.slug)),
].map((post) => withFaq(withSeoTitle(post)));

export function getAnyBlogPost(slug: string): BlogPost | undefined {
  return ALL_BLOG_POSTS.find((post) => post.slug === slug);
}
