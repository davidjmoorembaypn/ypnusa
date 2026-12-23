import type { PillarPost } from "@/content/blog-pillars/types";
import { PILLAR_AGENTIC_AI } from "@/content/blog-pillars/agentic-ai-assistants-for-loan-officers";
import { PILLAR_ASSET_DEPLETION } from "@/content/blog-pillars/asset-depletion-mortgage-loans-guide-for-loan-officers";
import { PILLAR_DSCR_BANK_STATEMENT } from "@/content/blog-pillars/dscr-and-bank-statement-loans-guide-for-loan-officers";
import { PILLAR_ZIP_TERRITORIES } from "@/content/blog-pillars/exclusive-zip-code-territories-vs-shared-mortgage-leads";
import { PILLAR_HARD_MONEY } from "@/content/blog-pillars/hard-money-loans-guide-for-loan-officers";
import { PILLAR_HMDA } from "@/content/blog-pillars/hmda-data-guide-for-loan-officers";
import { PILLAR_MARKETING_COMPLIANCE } from "@/content/blog-pillars/mortgage-marketing-compliance-guide-for-loan-officers";
import { PILLAR_PROBATE } from "@/content/blog-pillars/probate-mortgage-lending-guide-for-loan-officers";

/**
 * Pillar guides (Dec 23 2026): one long hub post per niche topic, each written by David Jonathan
 * Moore, MBA with every lending rule checked against a primary source (cited in the post). Each
 * child post shows a "Part of the complete guide" link up to its pillar, and each pillar lists its
 * children, so every topic has one clear hub. A post belongs to at most one pillar (tested).
 */
export const PILLAR_POSTS: readonly PillarPost[] = [
  PILLAR_AGENTIC_AI,
  PILLAR_ZIP_TERRITORIES,
  PILLAR_DSCR_BANK_STATEMENT,
  PILLAR_PROBATE,
  PILLAR_HARD_MONEY,
  PILLAR_ASSET_DEPLETION,
  PILLAR_HMDA,
  PILLAR_MARKETING_COMPLIANCE,
];

const PARENT: ReadonlyMap<string, PillarPost> = new Map(
  PILLAR_POSTS.flatMap((pillar) => pillar.children.map((child) => [child, pillar] as const)),
);

export function getPillar(slug: string): PillarPost | undefined {
  return PILLAR_POSTS.find((pillar) => pillar.slug === slug);
}

/** The pillar guide a post belongs to, if any. */
export function getParentPillar(slug: string): PillarPost | undefined {
  return PARENT.get(slug);
}

export interface TocEntry {
  id: string;
  text: string;
}

/** The jump-link table of contents: every `<h2 id="...">` in the body, in order. */
export function pillarToc(html: string): TocEntry[] {
  return [...html.matchAll(/<h2 id="([a-z0-9-]+)">([\s\S]*?)<\/h2>/g)].map((m) => ({
    id: m[1],
    text: m[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim(),
  }));
}

/** Words of body text, for the BlogPosting `wordCount`. */
export function pillarWordCount(html: string): number {
  return html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
}
