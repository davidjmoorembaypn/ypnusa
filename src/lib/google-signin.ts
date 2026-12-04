import { randomBytes } from "crypto";
import { normalizeEmail } from "@/lib/accounts";
import { safeNextPath } from "@/lib/email-login";
import { googleRedirectUri } from "@/lib/google-calendar";
import { signValue, verifySignedValue } from "@/lib/session";

/**
 * "Continue with Google" sign-in (OpenID Connect, email + basic profile only).
 *
 * Uses the same Google OAuth client as the Calendar connection and the same, already
 * registered redirect URI (/api/calendar/google/callback): the callback tells the two apart by
 * the state's "si." prefix. A sign-in asks Google only for openid, email and profile, never
 * calendar access.
 *
 * Login CSRF: the state carries a random nonce that must match a short-lived httpOnly cookie
 * set when the visitor clicked the button, and the ID token must carry the same nonce.
 */

export const GOOGLE_SIGNIN_STATE_PREFIX = "si.";
export const GOOGLE_SIGNIN_NONCE_COOKIE = "ypnus_g_signin";
export const GOOGLE_SIGNIN_MAX_AGE_SECONDS = 10 * 60;
const SIGNIN_SCOPES = ["openid", "email", "profile"];

export function googleSignInConfigured(): boolean {
  return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim());
}

export function newSignInNonce(): string {
  return randomBytes(18).toString("base64url");
}

export function isSignInState(state: string | null | undefined): boolean {
  return typeof state === "string" && state.startsWith(GOOGLE_SIGNIN_STATE_PREFIX);
}

export function signInState(nonce: string, next: string, now = Date.now()): string {
  const payload = `${nonce}.${Buffer.from(safeNextPath(next)).toString("base64url")}.${now}`;
  return `${GOOGLE_SIGNIN_STATE_PREFIX}${payload}.${signValue(`gsignin:${payload}`)}`;
}

export function readSignInState(state: string, now = Date.now()): { nonce: string; next: string } | null {
  if (!isSignInState(state)) return null;
  const parts = state.slice(GOOGLE_SIGNIN_STATE_PREFIX.length).split(".");
  if (parts.length !== 4) return null;
  const [nonce, nextB64, issued, signature] = parts;
  if (!nonce || !verifySignedValue(`gsignin:${nonce}.${nextB64}.${issued}`, signature)) return null;
  const issuedAt = Number(issued);
  if (!Number.isFinite(issuedAt) || now - issuedAt > GOOGLE_SIGNIN_MAX_AGE_SECONDS * 1000 || issuedAt > now + 60_000) return null;
  let next: string;
  try {
    next = safeNextPath(Buffer.from(nextB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  return { nonce, next };
}

export function googleSignInUrl(nonce: string, next: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: SIGNIN_SCOPES.join(" "),
    // Lets someone signed in to several Google accounts pick one; one tap otherwise.
    prompt: "select_account",
    state: signInState(nonce, next),
    nonce,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Checks the claims of an ID token received straight from Google's token endpoint over TLS
 * (OpenID Connect Core 3.1.3.7 lets a client skip the signature check in that case).
 */
export function verifiedEmailFromIdToken(
  idToken: unknown,
  expected: { clientId: string; nonce: string },
  now = Date.now(),
): string | null {
  if (typeof idToken !== "string") return null;
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") return null;
  const aud = claims.aud;
  if (!(aud === expected.clientId || (Array.isArray(aud) && aud.includes(expected.clientId)))) return null;
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now) return null;
  if (claims.nonce !== expected.nonce) return null;
  if (claims.email_verified !== true && claims.email_verified !== "true") return null;
  return normalizeEmail(claims.email);
}

/** Trades the code Google sent back for the person's verified email address. */
export async function emailFromGoogleCode(code: string, nonce: string): Promise<string | null> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID!.trim();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(),
      code,
      grant_type: "authorization_code",
      redirect_uri: googleRedirectUri(),
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await response.json().catch(() => ({}))) as { id_token?: unknown; error?: string };
  if (!response.ok) throw new Error(`Google sign-in failed (${response.status}${data.error ? `: ${data.error}` : ""}).`);
  return verifiedEmailFromIdToken(data.id_token, { clientId, nonce });
}
