import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { officerForEmail } from "@/lib/cerebro-queue";
import {
  chooseGbpLocation,
  disconnectGbp,
  gbpPublishEnabled,
  listGbpLocations,
  listGbpReviews,
  publishGbpPost,
  publishGbpReviewReply,
} from "@/lib/google-business";
import { enforceRateLimit } from "@/lib/rate-limit";
import { MARKETING_SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

/**
 * The signed-in officer's own Google Business Profile actions, each one a button they pressed:
 * { action: "locations" | "choose" | "reviews" | "post" | "reply" | "disconnect", ... }.
 * Everything but "disconnect" answers 404 while GBP_PUBLISH_ENABLED is off. Nothing here runs on a
 * schedule, and what Google returns is passed straight back and not stored.
 */
export async function POST(request: Request) {
  const session = await getSession().catch(() => null);
  if (!session) return NextResponse.json({ ok: false, error: "Sign in to use this tool." }, { status: 401 });
  // These change what the public sees on Google: only this site's own pages may ask.
  const origin = request.headers.get("origin");
  if (origin !== new URL(MARKETING_SITE_URL).origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ ok: false, error: "Open this from your YPN USA dashboard." }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = text(body?.action, 20);
  // Switched off: only "disconnect" exists, so a connection can always be removed.
  if (action !== "disconnect" && !gbpPublishEnabled()) return NextResponse.json({ ok: false, error: "Not available." }, { status: 404 });
  const officer = officerForEmail(session.email);
  if (!officer) return NextResponse.json({ ok: false, error: "Finish your profile setup first." }, { status: 400 });

  if (action === "disconnect") {
    await disconnectGbp(officer.id);
    return NextResponse.json({ ok: true });
  }

  const limited = enforceRateLimit(request, {
    scope: "google-profile",
    limit: 20,
    windowMs: 60_000,
    message: "Too many requests at once. Please wait a minute and try again.",
  });
  if (limited) return limited;

  const answer = <T,>(result: { ok: true; value: T } | { ok: false; error: string }, key: string) =>
    result.ok ? NextResponse.json({ ok: true, [key]: result.value }) : NextResponse.json({ ok: false, error: result.error }, { status: 400 });

  if (action === "locations") return answer(await listGbpLocations(officer), "locations");
  if (action === "choose") return answer(await chooseGbpLocation(officer, text(body?.account, 80), text(body?.location, 80)), "chosen");
  if (action === "reviews") return answer(await listGbpReviews(officer), "reviews");

  if (action === "post" || action === "reply") {
    // The officer must have ticked "I have read this" for this exact text.
    if (body?.confirmed !== true) return NextResponse.json({ ok: false, error: "Tick the box to confirm you have read it." }, { status: 400 });
    const draft = text(body?.text, 5000);
    // The officer's own NMLS line is expected; any other number is refused like the rest.
    const problems = checkMarketingCompliance({ fields: { draft }, nmlsId: officer.nmlsId });
    if (problems.length) {
      return NextResponse.json(
        { ok: false, error: `Fix this before it goes on Google: ${problems[0].replace(/^draft:\s*/, "")}` },
        { status: 400 },
      );
    }
    if (action === "post") return answer(await publishGbpPost(officer, draft), "post");
    return answer(await publishGbpReviewReply(officer, text(body?.reviewId, 220), draft), "reply");
  }
  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
