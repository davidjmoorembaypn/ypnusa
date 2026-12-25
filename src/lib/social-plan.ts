import { SOCIAL_POSTS, type SocialAudience, type SocialPost, type SocialPostType } from "@/content/social-posts";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { withMarketingDisclosures, type ComplianceOfficer } from "@/lib/compliance/guardrails";
import { readDb, writeDb } from "@/lib/db";
import { checkMarketingCompliance as scanAdvertising } from "@/lib/growth/compliance";
import { localDay } from "@/lib/officer-local-time";
import { officerPagePath, publicOfficerPageForUser } from "@/lib/officer-profile";
import { weekOf } from "@/lib/progress";
import type { EntitlementStatus } from "@/lib/session";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { OfficerSocialPlanRecord } from "@/lib/types";

/**
 * Cerebro as a social media coach: three questions, then a plan of 12 prepared posts, three a
 * week. The officer copies and posts them; nothing here posts anywhere.
 *
 * - Posts come in order but at the officer's own pace. A slow week never uses up the plan.
 * - Everything is kept by account id and signed from the saved profile, because a free account
 *   has no loan officer record.
 * - Wording comes from the fixed library (src/content/social-posts.ts). The officer's own edits
 *   pass the advertising checks before they are saved, and their disclosure lines are added last.
 */
export const POSTS_PER_WEEK = 3;
export const WEEKS_PER_PLAN = 4;
export const POSTS_PER_PLAN = POSTS_PER_WEEK * WEEKS_PER_PLAN;
/** Posts a free account gets: week one of its first plan. Paid plans get all of them, then a new plan. */
export const FREE_SOCIAL_POSTS = POSTS_PER_WEEK;
export const MAX_SOCIAL_TEXT = 2000;
const PLANS_PER_ROUND = SOCIAL_POSTS.length / POSTS_PER_PLAN;

export const SOCIAL_APPS = [
  { id: "facebook", name: "Facebook", url: "https://www.facebook.com/" },
  { id: "instagram", name: "Instagram", url: "https://www.instagram.com/" },
  { id: "linkedin", name: "LinkedIn", url: "https://www.linkedin.com/feed/" },
] as const;
export type SocialApp = (typeof SOCIAL_APPS)[number]["id"];

export const SOCIAL_AUDIENCES: ReadonlyArray<{ id: SocialAudience; name: string }> = [
  { id: "first_time", name: "First-time buyers" },
  { id: "owners", name: "People who already own a home" },
  { id: "self_employed", name: "Self-employed buyers" },
  { id: "agents", name: "Real estate agents" },
  { id: "everyone", name: "A bit of everyone" },
];

export const SOCIAL_TYPE_LABEL: Record<SocialPostType, string> = {
  tip: "Tip",
  question: "Common question",
  local: "Local",
  story: "Your story",
};

export interface SocialViewer {
  sub: string;
  role: string;
  status: EntitlementStatus;
}

export interface SocialAnswers {
  apps: SocialApp[];
  audience: SocialAudience;
  onCamera: boolean;
}

export interface SocialPostView {
  key: string;
  week: number;
  typeLabel: string;
  title: string;
  status: "open" | "posted" | "skipped" | "locked";
  /** Absent on a locked post: its wording never leaves the server. */
  detail?: {
    versions: Array<{ app: SocialApp; appName: string; appUrl: string; text: string; disclosures: string; edited: boolean; hasBlanks: boolean }>;
    photo: string;
    script?: string;
    note?: string;
  };
}

export interface SocialPlanView {
  /** False until they save their name and NMLS number: every mortgage post has to show them. */
  profileReady: boolean;
  answers: SocialAnswers | null;
  paid: boolean;
  /** 1 for the first plan. */
  planNumber: number;
  /** True when the whole library has been used and it has started again. */
  repeating: boolean;
  posts: SocialPostView[];
  nextKey: string | null;
  doneCount: number;
  lockedCount: number;
}

export type SocialResult = { ok: true; view: SocialPlanView } | { ok: false; code: "INVALID" | "NOT_FOUND" | "LOCKED" | "NEEDS_CHANGES" | "PROFILE_INCOMPLETE"; error: string; problems?: string[] };

const POST_BY_ID = new Map(SOCIAL_POSTS.map((post) => [post.id, post]));
const APP_BY_ID = new Map<string, (typeof SOCIAL_APPS)[number]>(SOCIAL_APPS.map((app) => [app.id, app]));
const BLANK = /\[[^\]\n]{2,}\]/;

/** Same rule as everywhere else: a live plan, a trial or an admin. */
export function hasPaidSocial(viewer: Pick<SocialViewer, "role" | "status">): boolean {
  return viewer.role === "admin" || viewer.status === "active" || viewer.status === "trialing";
}

export function socialPlanRecordFor(userId: string): OfficerSocialPlanRecord | undefined {
  return readDb().officerSocialPlans.find((record) => record.userId === userId);
}

export function hasSocialPlan(record: OfficerSocialPlanRecord | undefined): record is OfficerSocialPlanRecord {
  return Boolean(record && record.posts.length > 0);
}

const roundOf = (block: number) => Math.floor(block / PLANS_PER_ROUND);
/** Names a post in one pass through the library, so the second pass counts and pays again. */
const keyOf = (block: number, id: string) => `${roundOf(block)}-${id}`;

/** A tip, then a question or something local (turn about by week), then a story. */
function typeOfSlot(block: number, slot: number): SocialPostType {
  const week = block * WEEKS_PER_PLAN + Math.floor(slot / POSTS_PER_WEEK);
  return (["tip", week % 2 === 0 ? "question" : "local", "story"] as const)[slot % POSTS_PER_WEEK];
}

/**
 * The 12 posts of one plan. `keep` holds finished or edited posts in their places. Posts for the
 * officer's audience come first, then general ones, then the rest.
 */
function buildPosts(audience: SocialAudience, block: number, used: ReadonlySet<string>, keep: ReadonlyArray<string | null> = []): string[] {
  const taken = new Set([...used, ...keep.filter((id): id is string => Boolean(id))]);
  const rank = (post: SocialPost) => (audience !== "everyone" && post.audience === audience ? 0 : !post.audience ? 1 : audience === "everyone" ? 1 : 2);
  return Array.from({ length: POSTS_PER_PLAN }, (_, slot) => {
    const kept = keep[slot];
    if (kept) return kept;
    const type = typeOfSlot(block, slot);
    const pick = SOCIAL_POSTS.filter((post) => post.type === type && !taken.has(post.id)).sort((a, b) => rank(a) - rank(b))[0];
    taken.add(pick.id);
    return pick.id;
  });
}

/** Library ids finished earlier in this pass through the library. */
function usedThisRound(record: Pick<OfficerSocialPlanRecord, "done" | "block">): Set<string> {
  const prefix = `${roundOf(record.block)}-`;
  return new Set(Object.keys(record.done).filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)));
}

/** How the officer signs posts, from their saved profile. Null until it has a name and NMLS number. */
export function signerForUser(userId: string): ComplianceOfficer | null {
  const profile = readDb().agentOnboarding.find((record) => record.userId === userId)?.officerProfile;
  if (!profile?.fullName || !profile.nmlsId) return null;
  return {
    name: profile.fullName,
    nmlsId: profile.nmlsId,
    company: profile.company,
    companyNmlsId: profile.companyNmlsId,
    licenses: profile.licenses,
    equalHousing: profile.equalHousing,
  };
}

/** The library wording for one app: same message, each app's own habits. */
function wordingFor(post: SocialPost, app: SocialApp, pageUrl: string | null): string {
  const parts = [post.hook, post.body, post.ask];
  if (app === "instagram") {
    if (pageUrl) parts.push("Questions? The link is in my bio.");
    parts.push(post.tags.map((tag) => `#${tag}`).join(" "));
  } else if (pageUrl) {
    parts.push(`Questions? Start here: ${pageUrl}`);
  }
  return parts.join("\n\n");
}

/** What the advertising checks say about the officer's wording. Empty when it is fine to save. */
function wordingProblems(text: string, signer: ComplianceOfficer, ownWords: boolean): string[] {
  const basic = checkMarketingCompliance({
    fields: { post: text },
    nmlsId: signer.nmlsId,
    companyNmlsId: signer.companyNmlsId,
    // Typed by the officer on their own page, a count of years or loans is their own claim to make.
    ...(ownWords ? { facts: text } : {}),
  });
  // Fair housing wording and Social Security numbers. Missing lines are not a problem: they are added.
  const more = scanAdvertising(text, "social").findings.filter((finding) => finding.severity === "fix" && !finding.id.startsWith("missing_"));
  return [...new Set([...basic.map((line) => line.replace(/^post: /, "")), ...more.map((finding) => finding.message)])];
}

function answersOf(record: OfficerSocialPlanRecord): SocialAnswers {
  const apps = record.apps.filter((id): id is SocialApp => APP_BY_ID.has(id));
  return {
    apps: apps.length > 0 ? apps : ["facebook"],
    audience: SOCIAL_AUDIENCES.find((item) => item.id === record.audience)?.id ?? "everyone",
    onCamera: record.onCamera === true,
  };
}

function isLocked(viewer: SocialViewer, block: number, slot: number): boolean {
  return !hasPaidSocial(viewer) && (block > 0 || slot >= FREE_SOCIAL_POSTS);
}

export function socialPlanView(viewer: SocialViewer): SocialPlanView {
  const record = socialPlanRecordFor(viewer.sub);
  const signer = signerForUser(viewer.sub);
  const paid = hasPaidSocial(viewer);
  if (!hasSocialPlan(record)) {
    return { profileReady: Boolean(signer), answers: null, paid, planNumber: 1, repeating: false, posts: [], nextKey: null, doneCount: 0, lockedCount: 0 };
  }
  const answers = answersOf(record);
  const page = publicOfficerPageForUser(viewer.sub);
  const pageUrl = page ? `${MARKETING_SITE_URL}${officerPagePath(page.slug)}` : null;
  const posts = record.posts.flatMap((id, slot): SocialPostView[] => {
    const post = POST_BY_ID.get(id);
    if (!post) return [];
    const key = keyOf(record.block, id);
    const base = { key, week: Math.floor(slot / POSTS_PER_WEEK) + 1, typeLabel: SOCIAL_TYPE_LABEL[post.type], title: post.title };
    const done = record.done[key];
    if (!done && isLocked(viewer, record.block, slot)) return [{ ...base, status: "locked" }];
    if (!signer) return [{ ...base, status: done?.how ?? "open" }];
    const versions = answers.apps.map((appId) => {
      const app = APP_BY_ID.get(appId)!;
      const edit = record.edits[`${key}:${appId}`];
      const text = edit ?? wordingFor(post, appId, pageUrl);
      return {
        app: appId,
        appName: app.name,
        appUrl: app.url,
        text,
        disclosures: withMarketingDisclosures(text, signer, "social_caption").appended.join("\n"),
        edited: edit !== undefined,
        hasBlanks: BLANK.test(text),
      };
    });
    return [{
      ...base,
      status: done?.how ?? "open",
      detail: { versions, photo: post.photo, ...(answers.onCamera ? { script: post.script } : {}), ...(post.note ? { note: post.note } : {}) },
    }];
  });
  return {
    profileReady: Boolean(signer),
    answers,
    paid,
    planNumber: record.block + 1,
    repeating: roundOf(record.block) > 0,
    posts,
    nextKey: posts.find((post) => post.status === "open")?.key ?? null,
    doneCount: posts.filter((post) => post.status === "posted" || post.status === "skipped").length,
    lockedCount: posts.filter((post) => post.status === "locked").length,
  };
}

/** Reads the three answers, or null when one is missing or not on the list. */
export function parseSocialAnswers(input: Record<string, unknown>): SocialAnswers | null {
  const apps = Array.isArray(input.apps) ? SOCIAL_APPS.map((app) => app.id).filter((id) => (input.apps as unknown[]).includes(id)) : [];
  const audience = SOCIAL_AUDIENCES.find((item) => item.id === input.audience)?.id;
  if (apps.length === 0 || !audience || typeof input.onCamera !== "boolean") return null;
  return { apps, audience, onCamera: input.onCamera };
}

function blankRecord(userId: string, now: Date): OfficerSocialPlanRecord {
  const stamp = now.toISOString();
  return { userId, createdAt: stamp, updatedAt: stamp, apps: [], audience: "everyone", onCamera: false, block: 0, posts: [], done: {}, edits: {} };
}

function changeRecord(userId: string, now: Date, change: (record: OfficerSocialPlanRecord) => void): void {
  writeDb((db) => {
    let record = db.officerSocialPlans.find((item) => item.userId === userId);
    if (!record) {
      record = blankRecord(userId, now);
      db.officerSocialPlans.push(record);
    }
    change(record);
    record.updatedAt = now.toISOString();
  });
}

/**
 * Starts the plan, or changes the answers. Finished and edited posts stay where they are. So do a
 * free account's three posts, or changing the audience again and again would show it many more.
 */
export function saveSocialAnswers(viewer: SocialViewer, answers: SocialAnswers, now: Date = new Date()): SocialResult {
  if (!signerForUser(viewer.sub)) return { ok: false, code: "PROFILE_INCOMPLETE", error: "Add your name and NMLS number first. Every mortgage post has to show them." };
  changeRecord(viewer.sub, now, (record) => {
    const keep = record.posts.map((id, slot) => {
      if (!hasPaidSocial(viewer) && !isLocked(viewer, record.block, slot)) return id;
      const key = keyOf(record.block, id);
      return record.done[key] || Object.keys(record.edits).some((edit) => edit.startsWith(`${key}:`)) ? id : null;
    });
    record.posts = record.audience === answers.audience && record.posts.length > 0 ? record.posts : buildPosts(answers.audience, record.block, usedThisRound(record), keep);
    record.apps = answers.apps;
    record.audience = answers.audience;
    record.onCamera = answers.onCamera;
    delete record.declined;
  });
  return { ok: true, view: socialPlanView(viewer) };
}

/** "Not for me": Today stops asking. The page and the chat still work if they change their mind. */
export function declineSocialPlan(userId: string, now: Date = new Date()): void {
  changeRecord(userId, now, (record) => {
    record.declined = true;
  });
}

type Found = { ok: true; record: OfficerSocialPlanRecord } | Extract<SocialResult, { ok: false }>;

function findPost(viewer: SocialViewer, key: string): Found {
  const record = socialPlanRecordFor(viewer.sub);
  const slot = hasSocialPlan(record) ? record.posts.findIndex((id) => keyOf(record.block, id) === key) : -1;
  if (!record || slot < 0) return { ok: false, code: "NOT_FOUND", error: "That post isn't in your plan any more. Refresh to see your current one." };
  if (!record.done[key] && isLocked(viewer, record.block, slot)) return { ok: false, code: "LOCKED", error: "That post comes with a paid plan." };
  return { ok: true, record };
}

/**
 * Saves the officer's own wording for one app, once it passes the advertising checks. An empty
 * text puts Cerebro's wording back. `ownWords`: the officer typed it themselves (not the chat).
 */
export function saveSocialEdit(viewer: SocialViewer, input: { key: string; app: string; text: string; ownWords: boolean }, now: Date = new Date()): SocialResult {
  const found = findPost(viewer, input.key);
  if (!found.ok) return found;
  if (!answersOf(found.record).apps.some((app) => app === input.app)) return { ok: false, code: "INVALID", error: "That app isn't in your plan." };
  const signer = signerForUser(viewer.sub);
  if (!signer) return { ok: false, code: "PROFILE_INCOMPLETE", error: "Add your name and NMLS number first. Every mortgage post has to show them." };
  const text = input.text.replace(/\r\n/g, "\n").trim();
  if (text.length > MAX_SOCIAL_TEXT) return { ok: false, code: "INVALID", error: `Keep it under ${MAX_SOCIAL_TEXT} characters.` };
  if (text) {
    const problems = wordingProblems(text, signer, input.ownWords);
    if (problems.length > 0) return { ok: false, code: "NEEDS_CHANGES", error: "Not saved yet. Mortgage advertising rules need a change first.", problems };
  }
  changeRecord(viewer.sub, now, (record) => {
    if (text) record.edits[`${input.key}:${input.app}`] = text;
    else delete record.edits[`${input.key}:${input.app}`];
  });
  return { ok: true, view: socialPlanView(viewer) };
}

/** Marks a post posted or skipped. When all 12 are done, the next plan is ready straight away. */
export function finishSocialPost(viewer: SocialViewer, key: string, how: "posted" | "skipped", now: Date = new Date()): SocialResult {
  const found = findPost(viewer, key);
  if (!found.ok) return found;
  changeRecord(viewer.sub, now, (record) => {
    // Checked inside the write: a second tap changes nothing.
    if (record.done[key]) return;
    record.done[key] = { how, at: now.toISOString() };
    if (!record.posts.every((id) => record.done[keyOf(record.block, id)])) return;
    record.block += 1;
    record.posts = buildPosts(answersOf(record).audience, record.block, usedThisRound(record));
    // Edits of finished posts from earlier plans are no longer shown anywhere.
    const current = new Set(record.posts.map((id) => keyOf(record.block, id)));
    for (const edit of Object.keys(record.edits)) if (!current.has(edit.slice(0, edit.lastIndexOf(":")))) delete record.edits[edit];
  });
  return { ok: true, view: socialPlanView(viewer) };
}

/** Finished posts that earn points: the first each day, and three a week at most. Oldest first. */
export function socialPostsThatPay(userId: string, timeZone: string): Array<[string, { at: string }]> {
  const days = new Set<string>();
  const perWeek = new Map<string, number>();
  return Object.entries(socialPlanRecordFor(userId)?.done ?? {})
    .sort(([, a], [, b]) => a.at.localeCompare(b.at))
    .filter(([, item]) => {
      const at = new Date(item.at);
      const day = localDay(at, timeZone);
      const week = weekOf(at, timeZone);
      const count = perWeek.get(week) ?? 0;
      if (days.has(day) || count >= POSTS_PER_WEEK) return false;
      days.add(day);
      perWeek.set(week, count + 1);
      return true;
    });
}

/** The post Today should offer now: at most one a day and three a week, so it never piles up. */
export function socialPostDue(viewer: SocialViewer, now: Date, timeZone: string): SocialPostView | null {
  const record = socialPlanRecordFor(viewer.sub);
  if (!hasSocialPlan(record) || record.declined) return null;
  const times = Object.values(record.done).map((item) => new Date(item.at));
  if (times.some((at) => localDay(at, timeZone) === localDay(now, timeZone))) return null;
  if (times.filter((at) => weekOf(at, timeZone) === weekOf(now, timeZone)).length >= POSTS_PER_WEEK) return null;
  const view = socialPlanView(viewer);
  return view.profileReady ? (view.posts.find((post) => post.key === view.nextKey) ?? null) : null;
}
