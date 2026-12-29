import { NextResponse } from "next/server";
import { consumeLoginToken } from "@/lib/email-login";
import { logApiError } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getSiteOrigin } from "@/lib/request-host";
import { completeSignIn } from "@/lib/sign-in";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Form POST from /login/verify. Burns the one-time token, creates the account on first
 * sign-in, reads the current plan from the Stripe-fed ledger and starts the session.
 */
export async function POST(request: Request) {
  const origin = await getSiteOrigin();
  // Links are long, single-use and expire in 15 minutes; this cap just stops
  // anyone hammering the endpoint with guessed tokens.
  if (!rateLimit(`auth-email-link-verify:${clientKey(request)}`, 10, 60_000).ok) {
    return NextResponse.redirect(new URL("/login?error=rate", origin), 303);
  }
  try {
    const form = await request.formData();
    const result = consumeLoginToken(form.get("token"));
    if (!result.ok) {
      const reason = result.code === "EXPIRED_TOKEN" ? "expired" : result.code === "USED_TOKEN" ? "used" : "invalid";
      return NextResponse.redirect(new URL(`/login?error=${reason}`, origin), 303);
    }

    const signedIn = await completeSignIn(result.email, result.next, origin, result.adClick);
    if (!signedIn.ok) return NextResponse.redirect(new URL(`/login?error=${signedIn.error}`, origin), 303);
    return NextResponse.redirect(signedIn.destination, 303);
  } catch (error) {
    logApiError("/api/auth/email-link/verify", error);
    return NextResponse.redirect(new URL("/login?error=failed", origin), 303);
  }
}
