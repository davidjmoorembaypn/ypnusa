import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import type { AiProvider } from "@/lib/ai/provider";
import type { WebsiteSeoCheckRecord } from "@/lib/types";
import type { CheckStatus, OfficerSiteContext, SeoCheck, SeoReport } from "./analyze";
import { FIX_WHERE, ruleOptions } from "./fix-it";
import type { FixKind } from "./fix-kinds";

/**
 * Website Autopilot's review of a real website. It starts from the free website check (the page
 * itself, Google's speed test, robots, sitemap and links), so every finding is about this site,
 * not a template. Cerebro, on the deeper-thinking model, then reads what the page actually says and
 * rewrites only the parts that hold it back, ranked by impact, and says what already works.
 *
 * Each rewrite comes with the current wording, so the dashboard can show a before-and-after preview
 * of the search result and the top of the page. Nothing here changes the website: the officer picks
 * the rewrites they want and pastes them, or saves them for approval.
 *
 * Without an AI provider, or when its draft fails the checks, the rewrites are built by rule from
 * the officer's own details, only for the parts the check found weak.
 */

export type ReviewArea = "title" | "description" | "h1" | "intro" | "cta";
export type ReviewImpact = "high" | "medium" | "low";

export interface ReviewChange {
  area: ReviewArea;
  impact: ReviewImpact;
  /** What the check found, in plain words. */
  problem: string;
  /** What the page says now, or "" when it says nothing. */
  before: string;
  after: string;
  why: string;
  /** Where to paste it. */
  where: string;
}

export interface OtherFix {
  checkId: string;
  label: string;
  found: string;
  fix: string;
  impact: ReviewImpact;
}

export interface SiteReview {
  url: string;
  score: number;
  grade: SeoReport["grade"];
  /** Two or three honest sentences about the page as it is. */
  summary: string;
  /** What already works, so the officer doesn't change it. */
  keep: string[];
  /** Copy rewrites, most important first, each with before and after. */
  changes: ReviewChange[];
  /** Fixes that aren't wording (speed, schema, NMLS footer, tap-to-call), most important first. */
  otherFixes: OtherFix[];
  /** What the page shows now, for the "before" preview. */
  current: Record<ReviewArea, string>;
  /** "cerebro" when the rewrites were written by the AI, "rule" when built by the server. */
  source: "cerebro" | "rule";
}

export const AREA_LABEL: Record<ReviewArea, string> = {
  title: "Page title in Google",
  description: "Description in Google",
  h1: "Main headline",
  intro: "Opening paragraph",
  cta: "Main button",
};

/** Length limits, matching what Google shows and what fits a hero section. */
export const AREA_LIMITS: Record<ReviewArea, { min: number; max: number }> = {
  title: { min: 25, max: 65 },
  description: { min: 100, max: 160 },
  h1: { min: 10, max: 70 },
  intro: { min: 120, max: 600 },
  cta: { min: 6, max: 32 },
};

/** The website check behind each area. */
const AREA_CHECKS: Record<ReviewArea, string[]> = {
  title: ["title"],
  description: ["description"],
  h1: ["h1"],
  intro: ["content", "local-keywords"],
  cta: [],
};

const AREA_FIX_KIND: Record<ReviewArea, FixKind | null> = {
  title: "title",
  description: "description",
  h1: "h1",
  intro: "intro",
  cta: null,
};

const CTA_WHERE = "Use this as the wording on the main button at the top of your home page.";

const COPY_CHECK_IDS = new Set(Object.values(AREA_CHECKS).flat());

function impactOf(check: Pick<SeoCheck, "status" | "weight">): ReviewImpact {
  if (check.status === "fail") return check.weight >= 8 ? "high" : "medium";
  return check.weight >= 8 ? "medium" : "low";
}

const IMPACT_ORDER: Record<ReviewImpact, number> = { high: 0, medium: 1, low: 2 };

function weak(status: CheckStatus): boolean {
  return status === "fail" || status === "warn";
}

function currentFor(report: SeoReport): Record<ReviewArea, string> {
  const page = report.page;
  return {
    title: page?.title ?? "",
    description: page?.description ?? "",
    h1: page?.h1 ?? "",
    intro: page?.intro ?? "",
    cta: page?.ctas?.[0] ?? "",
  };
}

/** The weakest check behind an area, or undefined when all of them pass. */
function weakCheckFor(report: SeoReport, area: ReviewArea): SeoCheck | undefined {
  const ids = AREA_CHECKS[area];
  return report.checks
    .filter((check) => ids.includes(check.id) && weak(check.status))
    .sort((a, b) => IMPACT_ORDER[impactOf(a)] - IMPACT_ORDER[impactOf(b)])[0];
}

function cleanLine(text: unknown, max: number): string {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, max);
}

/** Checks one rewrite: allowed length, no links or code, and the same advertising checks as all Cerebro copy. */
export function validRewrite(area: ReviewArea, after: string, nmlsId?: string): boolean {
  const limit = AREA_LIMITS[area];
  if (after.length < limit.min || after.length > limit.max) return false;
  if (/<|>|https?:|www\./i.test(after)) return false;
  return checkMarketingCompliance({ fields: { [area]: after }, nmlsId }).length === 0;
}

const GENERIC_WORDING = /^(home|welcome|untitled|home ?page|index|about|my site|new page)\b/i;

/**
 * True when the current wording is missing or a placeholder. A template only fills a gap: it never
 * replaces wording the owner wrote, because a template can't know what the page is for (a software
 * company's home page is not a loan officer's). Rewriting real copy is Cerebro's job.
 */
export function isGap(area: ReviewArea, text: string): boolean {
  const value = text.trim();
  if (!value) return true;
  switch (area) {
    case "title":
      return value.length < 20 || GENERIC_WORDING.test(value);
    case "h1":
      return value.length < 12 || GENERIC_WORDING.test(value);
    case "description":
      return value.length < 50;
    case "intro":
      return value.split(/\s+/).length < 15;
    case "cta":
      return /^(submit|click here|go|send|more)$/i.test(value);
  }
}

/** Rule-built rewrites for the weak areas whose current wording is missing or a placeholder. */
export function ruleChanges(report: SeoReport, ctx: OfficerSiteContext): ReviewChange[] {
  const current = currentFor(report);
  const changes: ReviewChange[] = [];
  for (const area of ["title", "description", "h1", "intro"] as const) {
    const check = weakCheckFor(report, area);
    const kind = AREA_FIX_KIND[area];
    if (!check || !kind || !isGap(area, current[area])) continue;
    // Only offer wording that will pass the same checks as a save; profile details can push a template past them.
    const option = ruleOptions(kind, ctx, report.finalUrl).find((item) => item.code !== current[area] && validRewrite(area, item.code, ctx.nmlsId));
    if (!option) continue;
    changes.push({
      area,
      impact: impactOf(check),
      problem: check.found,
      before: current[area],
      after: option.code,
      why: check.fix ?? check.found,
      where: FIX_WHERE[kind],
    });
  }
  return changes.sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]);
}

function otherFixesFor(report: SeoReport): OtherFix[] {
  return report.checks
    .filter((check) => weak(check.status) && !COPY_CHECK_IDS.has(check.id) && check.fix)
    .map((check) => ({ checkId: check.id, label: check.label, found: check.found, fix: check.fix!, impact: impactOf(check) }))
    .sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact])
    .slice(0, 6);
}

function ruleKeep(report: SeoReport): string[] {
  return report.checks
    .filter((check) => check.status === "pass" && check.weight >= 6)
    .slice(0, 5)
    .map((check) => check.found);
}

function ruleSummary(report: SeoReport, changes: number, others: number): string {
  const opener =
    report.grade === "Strong"
      ? `This page is in good shape (${report.score}/100), so don't rebuild it.`
      : report.grade === "Good start"
        ? `This page is a good start (${report.score}/100). A few focused changes will help more than a redesign.`
        : `This page scores ${report.score}/100. The fixes below are ordered so the first ones help most.`;
  if (!changes && !others) return `${opener} Nothing important needs changing right now.`;
  const parts = [changes ? `${changes} wording change${changes === 1 ? "" : "s"}` : "", others ? `${others} other fix${others === 1 ? "" : "es"}` : ""].filter(Boolean);
  return `${opener} I found ${parts.join(" and ")} worth making; keep everything else.`;
}

function aiSystemPrompt(report: SeoReport, ctx: OfficerSiteContext, leadGoal?: string): string {
  const current = currentFor(report);
  const weakChecks = report.checks.filter((check) => weak(check.status)).slice(0, 12);
  const passing = report.checks.filter((check) => check.status === "pass").slice(0, 12);
  const facts = [
    ctx.fullName ? `Name: ${ctx.fullName}` : "",
    ctx.company ? `Company: ${ctx.company}` : "",
    ctx.city ? `City: ${ctx.city}${ctx.state ? `, ${ctx.state}` : ""}` : ctx.state ? `State: ${ctx.state}` : "",
    leadGoal && leadGoal !== "all" ? `Wants more: ${leadGoal} leads` : "",
  ].filter(Boolean);
  return [
    "You are Cerebro, YPN USA's website specialist. Review one real web page for its owner and rewrite only what holds it back. Think it through carefully first.",
    "First work out what the page is for and who it speaks to, from what it says. Keep its purpose and voice: improve it, don't turn it into a different kind of business.",
    "Rules for every rewrite: no interest rates, APRs, percentages, payment or down-payment amounts; no guarantees, approval or closing timelines; no 'best', 'lowest' or '#1'; no urgency; no years in business, loan counts, reviews or awards unless the page already states them; never write an NMLS number. Plain US English.",
    `Facts about the owner (use only these and what the page says):\n${facts.join("\n") || "(none given)"}`,
    `What the page says now:\nTitle: ${current.title || "(none)"}\nDescription: ${current.description || "(none)"}\nMain headline: ${current.h1 || "(none)"}\nOpening paragraph: ${current.intro || "(none)"}\nMain button: ${current.cta || "(none found)"}\nWords on page: ${report.page?.words ?? 0}`,
    `Website check score: ${report.score}/100 (${report.grade}).\nWhat needs work:\n${weakChecks.map((check) => `- [${check.status}, weight ${check.weight}] ${check.label}: ${check.found}`).join("\n") || "- nothing"}\nWhat passes:\n${passing.map((check) => `- ${check.label}: ${check.found}`).join("\n") || "- nothing"}`,
    [
      "Answer with JSON only, no other text:",
      '{"summary": "2 or 3 honest sentences about this page as it is, naming what works and the one or two changes that matter most. If it is already strong, say so.",',
      ' "keep": ["up to 3 things that already work on this page, each one short sentence about this page specifically"],',
      ' "changes": [{"area": "title|description|h1|intro|cta", "impact": "high|medium|low", "after": "the new wording", "why": "one sentence on why this beats what is there now, specific to this page"}]}',
      `Include a change only when it clearly beats the current wording, at most 5, most important first. Lengths: title ${AREA_LIMITS.title.min}-${AREA_LIMITS.title.max} characters, description ${AREA_LIMITS.description.min}-${AREA_LIMITS.description.max}, headline ${AREA_LIMITS.h1.min}-${AREA_LIMITS.h1.max}, paragraph ${AREA_LIMITS.intro.min}-${AREA_LIMITS.intro.max}, button ${AREA_LIMITS.cta.min}-${AREA_LIMITS.cta.max}. An empty changes list is a fine answer for a strong page.`,
    ].join("\n"),
  ].join("\n\n");
}

interface AiReview {
  summary?: unknown;
  keep?: unknown;
  changes?: unknown;
}

function parseAiReview(text: string): AiReview | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as AiReview) : null;
  } catch {
    return null;
  }
}

const AREAS = new Set<ReviewArea>(["title", "description", "h1", "intro", "cta"]);
const IMPACTS = new Set<ReviewImpact>(["high", "medium", "low"]);

/** Keeps the AI's rewrites that pass every check, one per area, with the real "before" filled in by the server. */
export function acceptAiChanges(raw: unknown, report: SeoReport, ctx: OfficerSiteContext): ReviewChange[] {
  if (!Array.isArray(raw)) return [];
  const current = currentFor(report);
  const seen = new Set<ReviewArea>();
  const out: ReviewChange[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const area = entry.area as ReviewArea;
    if (!AREAS.has(area) || seen.has(area)) continue;
    const after = cleanLine(entry.after, AREA_LIMITS[area].max + 40);
    if (!validRewrite(area, after, ctx.nmlsId) || after === current[area]) continue;
    const why = cleanLine(entry.why, 240);
    if (!why || checkMarketingCompliance({ fields: { why }, nmlsId: ctx.nmlsId }).length) continue;
    const check = weakCheckFor(report, area);
    const kind = AREA_FIX_KIND[area];
    seen.add(area);
    out.push({
      area,
      impact: IMPACTS.has(entry.impact as ReviewImpact) ? (entry.impact as ReviewImpact) : check ? impactOf(check) : "low",
      problem: check?.found ?? (current[area] ? "Works, but could be clearer." : "The page doesn't have one."),
      before: current[area],
      after,
      why,
      where: kind ? FIX_WHERE[kind] : CTA_WHERE,
    });
  }
  return out.sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]).slice(0, 5);
}

function acceptKeep(raw: unknown, nmlsId?: string): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => cleanLine(item, 200))
    .filter((line) => line.length >= 10 && !/<|https?:/i.test(line) && checkMarketingCompliance({ fields: { keep: line }, nmlsId }).length === 0)
    .slice(0, 3);
}

/**
 * Builds the review from a finished website check. With a provider, Cerebro writes the summary and
 * rewrites on the deeper-thinking model; any weak area it skipped or got wrong falls back to the
 * rule-built rewrite, so a real problem is never left without a fix.
 */
export async function reviewSite(input: {
  report: SeoReport;
  context: OfficerSiteContext;
  leadGoal?: string;
  provider: AiProvider | null;
  /** How long Cerebro may take. Chat passes less so the answer fits in its turn. */
  timeoutMs?: number;
  /** Chat turns skip the slower thinking pass to stay inside their time budget. */
  quick?: boolean;
}): Promise<SiteReview> {
  const { report, context } = input;
  const rules = ruleChanges(report, context);
  const otherFixes = otherFixesFor(report);
  const base = {
    url: report.finalUrl || report.url,
    score: report.score,
    grade: report.grade,
    otherFixes,
    current: currentFor(report),
  };

  if (input.provider) {
    try {
      const result = await input.provider.generate({
        system: aiSystemPrompt(report, context, input.leadGoal),
        messages: [{ role: "user", content: "Review the page now." }],
        maxTokens: 2500,
        timeoutMs: input.timeoutMs ?? 60_000,
        toolChoice: "none",
        ...(input.quick ? {} : { thinking: "deep" as const }),
      });
      const parsed = parseAiReview(result.text);
      if (parsed) {
        const ai = acceptAiChanges(parsed.changes, report, context);
        const covered = new Set(ai.map((change) => change.area));
        const changes = [...ai, ...rules.filter((change) => !covered.has(change.area))]
          .sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact])
          .slice(0, 5);
        const summary = cleanLine(parsed.summary, 600);
        const keep = acceptKeep(parsed.keep, context.nmlsId);
        const summaryOk = summary.length >= 30 && checkMarketingCompliance({ fields: { summary }, nmlsId: context.nmlsId }).length === 0;
        return {
          ...base,
          summary: summaryOk ? summary : ruleSummary(report, changes.length, otherFixes.length),
          keep: keep.length ? keep : ruleKeep(report),
          changes,
          source: ai.length || summaryOk ? "cerebro" : "rule",
        };
      }
    } catch (error) {
      console.error("[autopilot-review] Cerebro review failed", error instanceof Error ? error.message : error);
    }
  }

  return { ...base, summary: ruleSummary(report, rules.length, otherFixes.length), keep: ruleKeep(report), changes: rules, source: "rule" };
}

/** The page as it would read with the chosen changes, for the "after" preview. */
export function applyChanges(current: Record<ReviewArea, string>, changes: readonly Pick<ReviewChange, "area" | "after">[]): Record<ReviewArea, string> {
  const next = { ...current };
  for (const change of changes) next[change.area] = change.after;
  return next;
}

/** The autopilot change type each area is stored as. */
export const AREA_CHANGE_TYPE = {
  title: "seo_title",
  description: "seo_meta_description",
  h1: "headline",
  intro: "audience_positioning",
  cta: "cta",
} as const satisfies Record<ReviewArea, string>;

const CTA_RULE_OPTIONS = ["Talk With Me About Your Loan", "Start My Home Loan", "Get My Free Loan Review", "Call Me Today"];

/**
 * Up to three other versions of one rewrite, so the officer can pick wording that sounds like them.
 * Uses Cerebro when available; otherwise the rule-built options. Never returns the current wording.
 */
export async function anotherVersion(input: {
  area: ReviewArea;
  report: SeoReport;
  context: OfficerSiteContext;
  provider: AiProvider | null;
  avoid?: string[];
}): Promise<string[]> {
  const { area, report, context, provider } = input;
  const current = currentFor(report)[area];
  const avoid = new Set([current, ...(input.avoid ?? [])].filter(Boolean));
  const keep = (lines: string[]) => [...new Set(lines)].filter((line) => !avoid.has(line) && validRewrite(area, line, context.nmlsId)).slice(0, 3);

  if (provider) {
    try {
      const limit = AREA_LIMITS[area];
      const result = await provider.generate({
        system: [
          "You are Cerebro, YPN USA's website specialist, rewriting one part of a real web page for its owner.",
          "Rules: no interest rates, APRs, percentages, payment or down-payment amounts; no guarantees, approval or closing timelines; no 'best', 'lowest' or '#1'; no urgency; never write an NMLS number. Plain US English. Keep the page's purpose and voice.",
          `The page now: title "${currentFor(report).title}", headline "${currentFor(report).h1}", opening "${currentFor(report).intro.slice(0, 300)}".`,
          context.fullName ? `Owner: ${context.fullName}${context.company ? `, ${context.company}` : ""}${context.city ? `, ${context.city}` : ""}.` : "",
          `Write 3 different versions of the ${AREA_LABEL[area].toLowerCase()}, each ${limit.min} to ${limit.max} characters, one per line, nothing else.${avoid.size ? ` Not these: ${[...avoid].map((line) => `"${line}"`).join("; ")}.` : ""}`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        messages: [{ role: "user", content: "Write them now." }],
        maxTokens: area === "intro" ? 1200 : 400,
        timeoutMs: 25_000,
        toolChoice: "none",
      });
      const lines = result.text
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/^["“]|["”]$/g, "").trim())
        .filter(Boolean);
      const accepted = keep(lines);
      if (accepted.length) return accepted;
    } catch (error) {
      console.error("[autopilot-review] another version failed", error instanceof Error ? error.message : error);
    }
  }
  const kind = AREA_FIX_KIND[area];
  return keep(kind ? ruleOptions(kind, context, report.finalUrl).map((option) => option.code) : CTA_RULE_OPTIONS);
}

/** The saved review on a website check record, when it is for the page that record checked. */
export function storedReview(record: WebsiteSeoCheckRecord | null): SiteReview | null {
  const review = record?.autopilotReview as SiteReview | undefined;
  if (!review || typeof review !== "object" || !Array.isArray(review.changes) || typeof review.url !== "string" || !review.current) return null;
  const report = record?.report as SeoReport | undefined;
  const checked = report?.finalUrl || report?.url || record?.url;
  return checked && review.url !== checked && review.url !== record?.url ? null : review;
}
