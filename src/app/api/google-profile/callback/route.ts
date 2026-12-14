import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { completeGbpConnection, gbpPublishEnabled, readGbpConnectState } from "@/lib/google-business";
import { marketingUrl } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Google sends the officer back here after they allow (or refuse) access to their Business Profile. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (msg: string) => NextResponse.redirect(marketingUrl(`/dashboard/google-profile?msg=${encodeURIComponent(msg)}`));
  const session = await getSession().catch(() => null);
  if (!session) return NextResponse.redirect(marketingUrl("/login?next=/dashboard/google-profile"));
  if (!gbpPublishEnabled()) return back("Posting to Google isn't switched on yet.");
  if (url.searchParams.get("error")) return back("Google Business Profile wasn't connected.");
  const loId = readGbpConnectState(url.searchParams.get("state") ?? "");
  // The signed state must name the officer this session belongs to.
  if (!loId || officerForEmail(session.email)?.id !== loId) return back("That connection link expired. Try again.");
  const code = url.searchParams.get("code");
  if (!code) return back("Google Business Profile wasn't connected.");
  try {
    const result = await completeGbpConnection(loId, code);
    return back(result.ok ? "Connected. Now pick which profile to post to." : result.error);
  } catch (error) {
    console.error("[google-business] connect failed", error instanceof Error ? error.message : error);
    return back("Google Business Profile wasn't connected. Try again.");
  }
}
