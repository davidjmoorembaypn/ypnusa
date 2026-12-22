import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/email-login";
import {
  GOOGLE_SIGNIN_MAX_AGE_SECONDS,
  GOOGLE_SIGNIN_NONCE_COOKIE,
  googleSignInConfigured,
  googleSignInUrl,
  newSignInNonce,
} from "@/lib/google-signin";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { marketingUrl } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Continue with Google": sends the visitor to Google's account picker. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get("next"));
  // A visitor clicked a link, so being over the limit sends them back to sign-in, not to raw JSON.
  const limited = rateLimit(`google-signin:${clientKey(request)}`, 20, 60_000);
  if (!googleSignInConfigured() || !limited.ok) {
    return NextResponse.redirect(marketingUrl(`/login?error=google&next=${encodeURIComponent(next)}`));
  }
  const nonce = newSignInNonce();
  const response = NextResponse.redirect(googleSignInUrl(nonce, next));
  response.cookies.set(GOOGLE_SIGNIN_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: GOOGLE_SIGNIN_MAX_AGE_SECONDS,
  });
  return response;
}
