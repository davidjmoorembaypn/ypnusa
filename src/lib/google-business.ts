import { createHash } from "node:crypto";
import { decryptValue, encryptValue, isEncryptedValue, piiEncryptionStatus } from "@/lib/crypto/pii";
import { readDb, writeDb, writeDbDurably } from "@/lib/db";
import { GBP_POST_MAX } from "@/lib/gbp-kit";
import { signValue, verifySignedValue } from "@/lib/session";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { LoanOfficerRecord } from "@/lib/types";

/**
 * Per-officer Google Business Profile connection: publish a post, or a reply to a review, that
 * the signed-in officer has read and pressed a button for.
 *
 * OFF unless GBP_PUBLISH_ENABLED=true in the server settings. With it off, nothing here is
 * reachable: the routes refuse and the dashboard page is the copy-and-paste kit only.
 *
 * Turning it on also needs, from the owner of the Google Cloud project:
 *  - Google's approval for the Business Profile APIs (quota is 0 until then, so every call fails);
 *  - https://ypnus.com/api/google-profile/callback added as a redirect URI on the OAuth client;
 *  - the business.manage scope added to the OAuth consent screen.
 *
 * Rules this file keeps, from Google's Business Profile API policies (read 2026-12-14):
 *  - Nothing is automated. Each publish is one request from a signed-in officer carrying the
 *    exact text they were shown. No schedule, no Cerebro tool and no weekly run calls this.
 *  - Nothing Google returns is stored. Reviews are fetched when the officer opens the list and
 *    live only in that response. Only the connection itself is kept on the officer's record.
 *  - Disconnecting revokes the token at Google as well as deleting it here.
 *
 * Kept apart from Google Calendar and Google sign-in on purpose: its own scope, consent link,
 * callback route, state prefix and token field, so neither of those changes.
 */

export const GBP_SCOPE = "https://www.googleapis.com/auth/business.manage";
/** Google's stated limit for a review reply is 4096 bytes; the kit writes far shorter ones. */
export const GBP_REPLY_MAX_BYTES = 4096;

const STATE_MAX_AGE_MS = 15 * 60 * 1000;
const ACCOUNTS_URL = "https://mybusinessaccountmanagement.googleapis.com/v1/accounts";
const INFO_BASE = "https://mybusinessbusinessinformation.googleapis.com/v1";
const V4_BASE = "https://mybusiness.googleapis.com/v4";
const ACCOUNT_RE = /^accounts\/[A-Za-z0-9_-]+$/;
const LOCATION_RE = /^locations\/[A-Za-z0-9_-]+$/;
const REVIEW_ID_RE = /^[A-Za-z0-9_-]{1,200}$/;

export function gbpPublishEnabled(): boolean {
  return (
    process.env.GBP_PUBLISH_ENABLED?.trim() === "true" &&
    Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()) &&
    piiEncryptionStatus() === "on"
  );
}

export function gbpRedirectUri(): string {
  return `${MARKETING_SITE_URL}/api/google-profile/callback`;
}

export function gbpConnectState(loId: string, now = Date.now()): string {
  const payload = `${loId}.${now}`;
  return `${payload}.${signValue(`gbp:${payload}`)}`;
}

export function readGbpConnectState(state: string, now = Date.now()): string | null {
  const parts = state.split(".");
  if (parts.length !== 3) return null;
  const [loId, issued, signature] = parts;
  if (!verifySignedValue(`gbp:${loId}.${issued}`, signature)) return null;
  if (!Number.isFinite(Number(issued)) || now - Number(issued) > STATE_MAX_AGE_MS) return null;
  return loId;
}

export function gbpConsentUrl(loId: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
    redirect_uri: gbpRedirectUri(),
    response_type: "code",
    scope: GBP_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state: gbpConnectState(loId),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/** `unknownOutcome`: the request left but no answer came back, so Google may have acted on it. */
export type GbpResult<T> = { ok: true; value: T } | { ok: false; error: string; unknownOutcome?: boolean };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(),
      ...body,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!response.ok) throw new Error(`Google sign-in failed (${response.status}${data.error ? `: ${data.error}` : ""}).`);
  return data;
}

const accessCache = new Map<string, { token: string; expiresAt: number }>();

/** For tests. */
export function resetGbpAccessCache(): void {
  accessCache.clear();
}

export async function completeGbpConnection(loId: string, code: string): Promise<GbpResult<null>> {
  if (!gbpPublishEnabled()) return fail("Posting to Google isn't switched on yet.");
  if (!readDb().loanOfficers.some((officer) => officer.id === loId)) return fail("No loan officer profile for this account.");
  const tokens = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: gbpRedirectUri() });
  if (!tokens.refresh_token || !tokens.access_token || !(tokens.scope ?? "").split(" ").includes(GBP_SCOPE)) {
    return fail("Google didn't grant access to your Business Profile. Try again and tick the box on Google's screen.");
  }
  const sealed = encryptValue(tokens.refresh_token);
  if (!isEncryptedValue(sealed)) return fail("Connecting needs encryption turned on on the server.");
  const saved = saveConnection(loId, {
    gbpRefreshToken: sealed,
    gbpConnectedAt: new Date().toISOString(),
    gbpAccount: undefined,
    gbpLocation: undefined,
    gbpLocationTitle: undefined,
    gbpRecentPosts: undefined,
  });
  if (!saved) return fail("We couldn't save the connection just now. Try again in a minute.");
  accessCache.set(loId, { token: tokens.access_token, expiresAt: Date.now() + (tokens.expires_in ?? 3000) * 1000 });
  return { ok: true, value: null };
}

type ConnectionFields = Pick<
  LoanOfficerRecord,
  "gbpRefreshToken" | "gbpConnectedAt" | "gbpAccount" | "gbpLocation" | "gbpLocationTitle" | "gbpRecentPosts"
>;
const CONNECTION_KEYS = ["gbpRefreshToken", "gbpConnectedAt", "gbpAccount", "gbpLocation", "gbpLocationTitle", "gbpRecentPosts"] as const;

let durableWrite: typeof writeDbDurably = writeDbDurably;

/** For tests: stand in for the durable write, or pass nothing to put the real one back. */
export function useGbpDurableWriterForTests(writer?: typeof writeDbDurably): void {
  durableWrite = writer ?? writeDbDurably;
}

/**
 * Writes connection fields and confirms they reached the disk. If they did not, the fields are put
 * back as they were, so the page never shows a connection or a profile that a restart would lose.
 * `keepOnFailure` is for removing a connection: the token stays gone from memory even when the
 * disk did not take it, because putting a token back is the one thing a disconnect must not do.
 */
function saveConnection(loId: string, fields: Partial<ConnectionFields>, keepOnFailure = false): boolean {
  const current = readDb().loanOfficers.find((item) => item.id === loId);
  if (!current) return false;
  const before: Partial<ConnectionFields> = {};
  const keep = <K extends keyof ConnectionFields>(key: K) => void (before[key] = current[key]);
  for (const key of CONNECTION_KEYS) keep(key);
  const apply = (values: Partial<ConnectionFields>) => (db: { loanOfficers: LoanOfficerRecord[] }) => {
    const record = db.loanOfficers.find((item) => item.id === loId);
    if (record) Object.assign(record, values);
  };
  try {
    durableWrite(apply(fields));
    return true;
  } catch (error) {
    console.error(`[google-business] connection not saved for ${loId}`, error instanceof Error ? error.message : error);
    writeDb(apply(keepOnFailure ? fields : before));
    return false;
  }
}

export interface GbpDisconnectOutcome {
  /** False when the connection could not be deleted on disk. */
  saved: boolean;
  /**
   * False when YPN USA's access was left in place at Google. Cancelling it there cancels everything
   * this site was granted by that Google account, so it is not done while the officer's Google
   * Calendar is connected: that would silently break their bookings.
   */
  revokedAtGoogle: boolean;
}

/** Deletes the connection here and, unless Google Calendar is connected too, cancels it at Google. */
export async function disconnectGbp(loId: string): Promise<GbpDisconnectOutcome> {
  const officer = readDb().loanOfficers.find((item) => item.id === loId);
  const sealed = officer?.gbpRefreshToken;
  accessCache.delete(loId);
  const cleared: Partial<ConnectionFields> = {};
  for (const key of CONNECTION_KEYS) cleared[key] = undefined;
  const saved = saveConnection(loId, cleared, true);
  if (!sealed || officer?.googleRefreshToken) return { saved, revokedAtGoogle: false };
  const decrypted = decryptValue<string>(sealed);
  if (!decrypted.ok || typeof decrypted.value !== "string") return { saved, revokedAtGoogle: false };
  try {
    const response = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: decrypted.value }),
      signal: AbortSignal.timeout(15_000),
    });
    return { saved, revokedAtGoogle: response.ok };
  } catch (error) {
    console.error(`[google-business] revoke failed for ${loId}`, error instanceof Error ? error.message : error);
    return { saved, revokedAtGoogle: false };
  }
}

async function accessToken(officer: LoanOfficerRecord): Promise<string | null> {
  if (!officer.gbpRefreshToken || !gbpPublishEnabled()) return null;
  const cached = accessCache.get(officer.id);
  if (cached && cached.expiresAt - 60_000 > Date.now()) return cached.token;
  const decrypted = decryptValue<string>(officer.gbpRefreshToken);
  if (!decrypted.ok || typeof decrypted.value !== "string") return null;
  try {
    const tokens = await tokenRequest({ refresh_token: decrypted.value, grant_type: "refresh_token" });
    if (!tokens.access_token) return null;
    accessCache.set(officer.id, { token: tokens.access_token, expiresAt: Date.now() + (tokens.expires_in ?? 3000) * 1000 });
    return tokens.access_token;
  } catch (error) {
    console.error(`[google-business] token refresh failed for ${officer.id}`, error instanceof Error ? error.message : error);
    return null;
  }
}

/** Plain words for a failed call. Google's own message is logged, never shown. */
function googleError(status: number): string {
  if (status === 401) return "Google no longer accepts this connection. Disconnect and connect again.";
  if (status === 403) return "Google refused this. You need to be an owner or manager of the profile.";
  if (status === 404) return "Google couldn't find that on your profile. It may have been removed.";
  if (status === 429) return "Google isn't accepting requests from YPN USA right now. Copy the draft and paste it into Google instead.";
  return "Google didn't accept that. Copy the draft and paste it into Google instead.";
}

async function google<T>(officer: LoanOfficerRecord, url: string, init?: { method: string; body: unknown }): Promise<GbpResult<T>> {
  const token = await accessToken(officer);
  if (!token) {
    // A stored connection that could not get a fresh pass from Google is usually a passing fault.
    return officer.gbpRefreshToken && gbpPublishEnabled()
      ? fail("We couldn't reach Google just now. Try again in a minute. If it keeps happening, disconnect and connect again.")
      : fail("Your Google Business Profile isn't connected. Connect it and try again.");
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: init?.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(init ? { "Content-Type": "application/json" } : {}) },
      body: init ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ok: false, error: "Google didn't answer in time. Try again in a minute.", unknownOutcome: true };
  }
  if (!response.ok) {
    console.error(`[google-business] ${init?.method ?? "GET"} ${new URL(url).pathname} failed for ${officer.id}: ${response.status}`);
    return fail(googleError(response.status));
  }
  return { ok: true, value: (await response.json().catch(() => ({}))) as T };
}

export interface GbpLocationChoice {
  account: string;
  location: string;
  title: string;
}

/** Every location this Google sign-in can manage, at most 5 accounts of 100 locations each. */
export async function listGbpLocations(officer: LoanOfficerRecord): Promise<GbpResult<GbpLocationChoice[]>> {
  const accounts = await google<{ accounts?: Array<{ name?: string }> }>(officer, `${ACCOUNTS_URL}?pageSize=20`);
  if (!accounts.ok) return accounts;
  const choices: GbpLocationChoice[] = [];
  let failed: string | null = null;
  for (const account of (accounts.value.accounts ?? []).slice(0, 5)) {
    if (!account.name || !ACCOUNT_RE.test(account.name)) continue;
    const locations = await google<{ locations?: Array<{ name?: string; title?: string }> }>(
      officer,
      `${INFO_BASE}/${account.name}/locations?readMask=name,title&pageSize=100`,
    );
    if (!locations.ok) {
      failed = locations.error;
      continue;
    }
    for (const location of locations.value.locations ?? []) {
      if (!location.name || !LOCATION_RE.test(location.name)) continue;
      choices.push({ account: account.name, location: location.name, title: (location.title ?? "Unnamed location").slice(0, 200) });
    }
  }
  // "Google lists no profiles" is only true when every account answered. Some profiles are better
  // than an error, so a partial list is still shown.
  if (!choices.length && failed) return fail(failed);
  return { ok: true, value: choices };
}

/** Saves which profile to post to. The pair must be one Google itself lists for this officer. */
export async function chooseGbpLocation(officer: LoanOfficerRecord, account: string, location: string): Promise<GbpResult<GbpLocationChoice>> {
  if (!ACCOUNT_RE.test(account) || !LOCATION_RE.test(location)) return fail("Pick a profile from the list.");
  const listed = await listGbpLocations(officer);
  if (!listed.ok) return listed;
  const chosen = listed.value.find((item) => item.account === account && item.location === location);
  if (!chosen) return fail("Pick a profile from the list.");
  const saved = saveConnection(officer.id, { gbpAccount: chosen.account, gbpLocation: chosen.location, gbpLocationTitle: chosen.title });
  if (!saved) return fail("We couldn't save that choice just now. Try again in a minute.");
  return { ok: true, value: chosen };
}

function parent(officer: LoanOfficerRecord): string | null {
  if (!officer.gbpAccount || !officer.gbpLocation) return null;
  if (!ACCOUNT_RE.test(officer.gbpAccount) || !LOCATION_RE.test(officer.gbpLocation)) return null;
  return `${officer.gbpAccount}/${officer.gbpLocation}`;
}

/** What the dashboard may know about the connection. Never includes the token. */
export function gbpStatus(officer: LoanOfficerRecord | undefined): {
  enabled: boolean;
  connected: boolean;
  locationTitle: string | null;
  /** The chosen profile as Google names it ("accounts/1/locations/2"). Sent back with each publish. */
  target: string | null;
} {
  const enabled = gbpPublishEnabled();
  const connected = enabled && Boolean(officer?.gbpRefreshToken);
  const target = connected && officer ? parent(officer) : null;
  return { enabled, connected, locationTitle: target ? (officer?.gbpLocationTitle ?? "Your profile") : null, target };
}

const STALE_TARGET = "The profile you publish to has changed since this page loaded. Reload the page, read the draft again, then publish.";

/** The officer agreed to publish to the profile on their screen: refuse if that is no longer the chosen one. */
function sameTarget(officer: LoanOfficerRecord, shown: string): boolean {
  const now = parent(readDb().loanOfficers.find((item) => item.id === officer.id) ?? officer);
  return Boolean(now) && now === shown;
}

// A post can't be taken back by a retry, so the same text to the same profile is refused for a
// while. The fingerprint of every post sent in that time is kept on the officer's record, so a
// restart or a page reload does not forget one, and a second post does not erase the first one's
// guard. It is checked and set in one locked write so two presses can't both pass.
const SAME_POST_WINDOW_MS = 10 * 60 * 1000;

type Reservation = "reserved" | "duplicate" | "not_saved";

/**
 * Records the post before it is sent, and confirms the record reached the disk. If it did not, the
 * record is taken back and the post is not sent: a guard a restart would lose is not a guard.
 */
function reservePost(loId: string, key: string, now: number): Reservation {
  let outcome: Reservation = "duplicate";
  const at = new Date(now).toISOString();
  try {
    durableWrite((db) => {
      const record = db.loanOfficers.find((item) => item.id === loId);
      if (!record) return;
      const recent = (record.gbpRecentPosts ?? []).filter((post) => now - Date.parse(post.at) <= SAME_POST_WINDOW_MS);
      if (recent.some((post) => post.key === key)) return;
      record.gbpRecentPosts = [...recent, { key, at }];
      outcome = "reserved";
    });
  } catch (error) {
    console.error(`[google-business] post not recorded for ${loId}`, error instanceof Error ? error.message : error);
    releasePost(loId, key, at);
    return "not_saved";
  }
  return outcome;
}

/** Forgets one post's fingerprint and leaves the others. With `at`, only the entry made at that moment. */
function releasePost(loId: string, key: string, at?: string): void {
  writeDb((db) => {
    const record = db.loanOfficers.find((item) => item.id === loId);
    if (!record?.gbpRecentPosts) return;
    const kept = record.gbpRecentPosts.filter((post) => post.key !== key || (at !== undefined && post.at !== at));
    record.gbpRecentPosts = kept.length ? kept : undefined;
  });
}

export interface GbpPostOutcome {
  /** Google's own word for it: LIVE, PROCESSING or REJECTED. */
  state: string;
  searchUrl: string | null;
}

export async function publishGbpPost(officer: LoanOfficerRecord, shownTarget: string, text: string, now = Date.now()): Promise<GbpResult<GbpPostOutcome>> {
  const where = parent(officer);
  if (!where) return fail("Pick which Google profile to post to first.");
  if (!sameTarget(officer, shownTarget)) return fail(STALE_TARGET);
  const summary = text.trim();
  if (!summary) return fail("There is nothing to post.");
  if (summary.length > GBP_POST_MAX) return fail(`That post is too long. Keep it under ${GBP_POST_MAX} characters.`);
  const key = createHash("sha256").update(`${where}\n${summary}`).digest("hex");
  const reservation = reservePost(officer.id, key, now);
  if (reservation === "duplicate") return fail("You already sent this exact post a moment ago. Check your profile before sending it again.");
  if (reservation === "not_saved") return fail("We couldn't record this post just now, so it was not sent. Try again in a minute.");
  const created = await google<{ state?: string; searchUrl?: string }>(officer, `${V4_BASE}/${where}/localPosts`, {
    method: "POST",
    body: { languageCode: "en-US", summary, topicType: "STANDARD" },
  });
  if (!created.ok) {
    // No answer is not a refusal: the post may be up, so the guard stays and the officer is told to look.
    if (created.unknownOutcome) return fail("Google didn't answer in time, so the post may or may not be up. Check your profile before you try again.");
    releasePost(officer.id, key);
    return created;
  }
  const searchUrl = created.value.searchUrl?.startsWith("https://") ? created.value.searchUrl : null;
  return { ok: true, value: { state: created.value.state ?? "PROCESSING", searchUrl } };
}

export interface GbpReview {
  reviewId: string;
  reviewer: string;
  stars: number;
  comment: string;
  createdAt: string | null;
  /** The reply already on Google, if any. Posting a new one replaces it. */
  existingReply: string | null;
}

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

/** The 20 most recently updated reviews, read from Google for this one response and not kept. */
export async function listGbpReviews(officer: LoanOfficerRecord): Promise<GbpResult<GbpReview[]>> {
  const where = parent(officer);
  if (!where) return fail("Pick which Google profile to use first.");
  const listed = await google<{
    reviews?: Array<{
      reviewId?: string;
      reviewer?: { displayName?: string };
      starRating?: string;
      comment?: string;
      createTime?: string;
      reviewReply?: { comment?: string };
    }>;
  }>(officer, `${V4_BASE}/${where}/reviews?pageSize=20&orderBy=${encodeURIComponent("updateTime desc")}`);
  if (!listed.ok) return listed;
  const reviews: GbpReview[] = [];
  for (const review of listed.value.reviews ?? []) {
    if (!review.reviewId || !REVIEW_ID_RE.test(review.reviewId)) continue;
    reviews.push({
      reviewId: review.reviewId,
      reviewer: (review.reviewer?.displayName ?? "A Google user").slice(0, 120),
      // 0 when Google gives no rating; the reply is then written without one.
      stars: STARS[review.starRating ?? ""] ?? 0,
      comment: (review.comment ?? "").slice(0, 2000),
      createdAt: review.createTime ?? null,
      existingReply: review.reviewReply?.comment?.slice(0, 4096) ?? null,
    });
  }
  return { ok: true, value: reviews };
}

export async function publishGbpReviewReply(officer: LoanOfficerRecord, shownTarget: string, reviewId: string, text: string): Promise<GbpResult<null>> {
  const where = parent(officer);
  if (!where) return fail("Pick which Google profile to use first.");
  if (!sameTarget(officer, shownTarget)) return fail(STALE_TARGET);
  if (!REVIEW_ID_RE.test(reviewId)) return fail("Pick a review from the list.");
  const comment = text.trim();
  if (!comment) return fail("There is nothing to post.");
  if (Buffer.byteLength(comment, "utf8") > GBP_REPLY_MAX_BYTES) return fail("That reply is too long for Google.");
  const sent = await google<unknown>(officer, `${V4_BASE}/${where}/reviews/${reviewId}/reply`, { method: "PUT", body: { comment } });
  return sent.ok ? { ok: true, value: null } : sent;
}
