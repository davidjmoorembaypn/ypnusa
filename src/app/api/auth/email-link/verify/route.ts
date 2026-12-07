import { NextResponse } from "next/server";
import { consumeLoginToken } from "@/lib/email-login";
import { logApiError } from "@/lib/http";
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
  try {
    const form = await request.formData();
    const result = consumeLoginToken(form.get("token"));
    if (!result.ok) {
      const reason = result.code === "EXPIRED_TOKEN" ? "expired" : result.code === "USED_TOKEN" ? "used" : "invalid";
      return NextResponse.redirect(new URL(`/login?error=${reason}`, origin), 303);
    }

    const signedIn = await completeSignIn(result.email, result.next, origin);
    if (!signedIn.ok) return NextResponse.redirect(new URL(`/login?error=${signedIn.error}`, origin), 303);
    return NextResponse.redirect(signedIn.destination, 303);
  } catch (error) {
    logApiError("/api/auth/email-link/verify", error);
    return NextResponse.redirect(new URL("/login?error=failed", origin), 303);
  }
}
