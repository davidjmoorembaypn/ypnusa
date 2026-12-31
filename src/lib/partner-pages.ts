import { randomBytes } from "node:crypto";
import { readDb, writeDbDurably } from "@/lib/db";
import { publicOfficerPageForUser, type PublicOfficerPage } from "@/lib/officer-profile";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { PartnerAgentRecord } from "@/lib/types";

/**
 * Shared market and payment pages (/partner/[slug]): a loan officer makes one for a ZIP code they hold
 * and lists one real estate agent on it. The page is the loan officer's own; the agent is named on it
 * only after their own yes, and hears about a buyer only after that buyer's yes (partner-agents.ts).
 *
 * RESPA Section 8 (12 U.S.C. 2607, 12 CFR 1024.14) bans giving anything of value for referrals. So there
 * is no payment, credit, reward or referral count anywhere here, a page never depends on how many buyers
 * an agent sends, and nothing in this file may add one.
 */

/** One loan officer's shared pages at a time. */
export const MAX_PARTNER_PAGES = 10;
const SOURCE = "partner-";

export type OpenPageResult = { ok: true; agent: PartnerAgentRecord } | { ok: false; reason: "not_found" | "zip" | "full" };

/** Gives this agent a page for one of the officer's own ZIP codes. A page they already have keeps its address. */
export function openPartnerPage(ownerUserId: string, agentId: string, zip: string): OpenPageResult {
  if (!publicOfficerPageForUser(ownerUserId)?.zips.includes(zip)) return { ok: false, reason: "zip" };
  let result: OpenPageResult = { ok: false, reason: "not_found" };
  writeDbDurably((db) => {
    const own = db.partnerAgents.filter((agent) => agent.ownerUserId === ownerUserId);
    const agent = own.find((item) => item.id === agentId);
    if (!agent) return;
    if (!agent.pageSlug && own.filter((item) => item.pageSlug).length >= MAX_PARTNER_PAGES) {
      result = { ok: false, reason: "full" };
      return;
    }
    agent.pageSlug ??= `${zip}-${randomBytes(5).toString("hex")}`;
    agent.pageZip = zip;
    result = { ok: true, agent };
  });
  return result;
}

/** Takes the page down. The agent stays on the officer's list. */
export function closePartnerPage(ownerUserId: string, agentId: string): string | null {
  let slug: string | null = null;
  writeDbDurably((db) => {
    const agent = db.partnerAgents.find((item) => item.id === agentId && item.ownerUserId === ownerUserId);
    if (!agent?.pageSlug) return;
    slug = agent.pageSlug;
    delete agent.pageSlug;
    delete agent.pageZip;
  });
  return slug;
}

export function partnersFor(ownerUserId: string): PartnerAgentRecord[] {
  return readDb().partnerAgents.filter((agent) => agent.ownerUserId === ownerUserId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface PublicPartnerPage {
  agent: PartnerAgentRecord;
  officer: PublicOfficerPage;
  zip: string;
}

/** Up only while the agent's yes stands and the officer still holds the ZIP code on a paid plan. */
export function publicPartnerPage(slug: string): PublicPartnerPage | null {
  if (!/^\d{5}-[0-9a-f]{10}$/.test(slug)) return null;
  const agent = readDb().partnerAgents.find((item) => item.pageSlug === slug);
  if (!agent?.pageZip || agent.status !== "confirmed" || !agent.pageAgreedAt) return null;
  const officer = publicOfficerPageForUser(agent.ownerUserId);
  return officer?.zips.includes(agent.pageZip) ? { agent, officer, zip: agent.pageZip } : null;
}

export function partnerPagePath(slug: string): string {
  return `/partner/${slug}`;
}

export function partnerPageUrl(slug: string): string {
  return `${MARKETING_SITE_URL}${partnerPagePath(slug)}`;
}

/** The lead source for a page. It is also how the server knows which agent a chat's page lists. */
export function partnerSource(slug: string): string {
  return `${SOURCE}${slug}`;
}

export function partnerAgentForChat(source: string | undefined, officerUserId: string): PartnerAgentRecord | undefined {
  if (!source?.startsWith(SOURCE)) return undefined;
  const page = publicPartnerPage(source.slice(SOURCE.length));
  return page?.agent.ownerUserId === officerUserId ? page.agent : undefined;
}

export const PARTNER_PAGE_STARTERS = ["What goes into a monthly payment?", "What do I need to get started?", "How much cash would I need?"] as const;
