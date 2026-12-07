import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { completeGoogleConnection, officerForViewer, readConnectState } from "@/lib/google-calendar";
import {
  GOOGLE_SIGNIN_NONCE_COOKIE,
  emailFromGoogleCode,
  googleSignInConfigured,
  isSignInState,
  readSignInState,
} from "@/lib/google-signin";
import { completeSignIn } from "@/lib/sign-in";
import { marketingUrl } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Google sends people back here twice over: after "Continue with Google" sign-in (state starts
 * "si.") and after an officer allows calendar access. One registered redirect URI serves both.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? "";
  if (isSignInState(state)) return finishGoogleSignIn(url, state);

  const back = (msg: string) => NextResponse.redirect(marketingUrl(`/portal/appointments?msg=${encodeURIComponent(msg)}`));
  const session = await getSession();
  if (!session) return NextResponse.redirect(marketingUrl("/login?next=/portal/appointments"));
  if (url.searchParams.get("error")) return back("Google Calendar wasn't connected.");
  const loId = readConnectState(state);
  // The signed state must name the same officer this session may connect.
  if (!loId || officerForViewer(session)?.id !== loId) return back("That connection link expired. Try again.");
  const code = url.searchParams.get("code");
  if (!code) return back("Google Calendar wasn't connected.");
  try {
    const result = await completeGoogleConnection(loId, code);
    return back(result.ok ? "Google Calendar connected. Cerebro now books around your real schedule." : result.error);
  } catch (error) {
    console.error("[google-calendar] connect failed", error instanceof Error ? error.message : error);
    return back("Google Calendar wasn't connected. Try again.");
  }
}

async function finishGoogleSignIn(url: URL, state: string) {
  const store = await cookies();
  const cookieNonce = store.get(GOOGLE_SIGNIN_NONCE_COOKIE)?.value;
  store.delete(GOOGLE_SIGNIN_NONCE_COOKIE);
  const parsed = readSignInState(state);
  const fail = (error: string) =>
    NextResponse.redirect(
      marketingUrl(`/login?error=${error}${parsed ? `&next=${encodeURIComponent(parsed.next)}` : ""}`),
      303,
    );
  // Cancelled at Google's screen: back to the sign-in page with no error banner.
  if (url.searchParams.get("error")) return NextResponse.redirect(marketingUrl(`/login${parsed ? `?next=${encodeURIComponent(parsed.next)}` : ""}`), 303);
  if (!googleSignInConfigured()) return fail("google");
  if (!parsed || !cookieNonce || cookieNonce !== parsed.nonce) return fail("google_expired");
  const code = url.searchParams.get("code");
  if (!code) return fail("google");
  try {
    const email = await emailFromGoogleCode(code, parsed.nonce);
    if (!email) return fail("google");
    const result = await completeSignIn(email, parsed.next, marketingUrl("/"));
    if (!result.ok) return fail(result.error);
    return NextResponse.redirect(result.destination, 303);
  } catch (error) {
    console.error("[google-signin] failed", error instanceof Error ? error.message : error);
    return fail("google");
  }
}
