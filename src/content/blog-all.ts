import { BLOG_POSTS, type BlogPost } from "@/content/blog";
import { PLAN_POSTS } from "@/content/blog-plan-2026-11";
import { ANSWER_POSTS } from "@/content/blog-answers-2026-11";
import { PREDICTIVE_ANALYTICS_PROBATE_MORTGAGE } from "@/content/blog-probate-analytics-2026-12";
import { COMPLIANCE_FIX_POSTS } from "@/content/blog-compliance-fixes-2026-12";
import { REWRITTEN_POSTS } from "@/content/blog-rewrites-2026-11";
import { WP_POSTS } from "@/content/wp-import";
import { BLOG_SEO_TITLES } from "@/content/blog-seo-titles";
import { PILLAR_POSTS } from "@/content/blog-pillars";

/**
 * Native hand-written posts plus the ~171 canonical posts migrated from
 * ypnus.com's WordPress (see src/content/wp-import/index.ts). Slugs don't
 * collide between the two sources (checked at build time by the export
 * script); if that ever changes, the native post wins.
 */
const NATIVE_POSTS: readonly BlogPost[] = [...PILLAR_POSTS, ...COMPLIANCE_FIX_POSTS, PREDICTIVE_ANALYTICS_PROBATE_MORTGAGE, ...ANSWER_POSTS, ...REWRITTEN_POSTS, ...PLAN_POSTS, ...BLOG_POSTS];

/** Gives a post with a too-long headline a short search-result title (see blog-seo-titles.ts). */
function withSeoTitle(post: BlogPost): BlogPost {
  const seoTitle = BLOG_SEO_TITLES[post.slug];
  return post.metaTitle || !seoTitle ? post : { ...post, metaTitle: seoTitle };
}

export const ALL_BLOG_POSTS: readonly BlogPost[] = [
  ...NATIVE_POSTS,
  ...WP_POSTS.filter((wp) => !NATIVE_POSTS.some((native) => native.slug === wp.slug)),
].map(withSeoTitle);

export function getAnyBlogPost(slug: string): BlogPost | undefined {
  return ALL_BLOG_POSTS.find((post) => post.slug === slug);
}
