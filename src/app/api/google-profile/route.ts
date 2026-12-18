import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { gbpOriginAllowed, handleGbpAction } from "@/lib/google-business-actions";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The signed-in officer's own Google Business Profile actions, each one a button they pressed:
 * { action: "locations" | "choose" | "reviews" | "post" | "reply" | "disconnect", ... }.
 * Everything but "disconnect" answers 404 while GBP_PUBLISH_ENABLED is off. Nothing here runs on a
 * schedule, and what Google returns is passed straight back and not stored. The rules live in
 * src/lib/google-business-actions.ts.
 */
export async function POST(request: Request) {
  const session = await getSession().catch(() => null);
  if (!session) return NextResponse.json({ ok: false, error: "Sign in to use this tool." }, { status: 401 });
  if (!gbpOriginAllowed(request.headers.get("origin"), request.url)) {
    return NextResponse.json({ ok: false, error: "Open this from your YPN USA dashboard." }, { status: 403 });
  }
  const limited = enforceRateLimit(request, {
    scope: "google-profile",
    limit: 20,
    windowMs: 60_000,
    message: "Too many requests at once. Please wait a minute and try again.",
  });
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const answer = await handleGbpAction(officerForEmail(session.email), body);
  return NextResponse.json(answer.json, { status: answer.status });
}
