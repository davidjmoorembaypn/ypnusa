import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { gameFor, moveViewerFor } from "@/lib/moves";
import { rateLimit } from "@/lib/rate-limit";
import { finishSocialPost, parseSocialAnswers, saveSocialAnswers, saveSocialEdit, type SocialResult } from "@/lib/social-plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } };
const STATUS = { INVALID: 400, NOT_FOUND: 404, LOCKED: 403, NEEDS_CHANGES: 422, PROFILE_INCOMPLETE: 409 } as const;

/**
 * POST /api/social-plan: the signed-in loan officer's social media plan.
 *   { action: "answers", apps, audience, onCamera }  start it, or change the answers
 *   { action: "edit", key, app, text }               save their own wording (empty text undoes it)
 *   { action: "finish", key, how }                   posted or skipped
 *
 * The officer and their plan come from the session, never the request. Posts nothing anywhere.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");

  const limited = rateLimit(`social-plan:${session.sub}`, 60, 60_000);
  if (!limited.ok) {
    return jsonError("Too many taps at once. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  }

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Nothing to do.", 400, "INVALID_BODY");
    const body = parsed.data;
    const viewer = moveViewerFor(session);
    let result: SocialResult;
    if (body.action === "answers") {
      const answers = parseSocialAnswers(body);
      if (!answers) return jsonError("Pick at least one app, who you want to reach, and whether you'll go on camera.", 400, "INVALID_ANSWERS");
      result = saveSocialAnswers(viewer, answers);
    } else if (body.action === "edit" && typeof body.key === "string" && typeof body.app === "string" && typeof body.text === "string") {
      result = saveSocialEdit(viewer, { key: body.key, app: body.app, text: body.text, ownWords: true });
    } else if (body.action === "finish" && typeof body.key === "string" && (body.how === "posted" || body.how === "skipped")) {
      result = finishSocialPost(viewer, body.key, body.how);
    } else {
      return jsonError("Nothing to do.", 400, "INVALID_BODY");
    }
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error, code: result.code, ...(result.problems ? { problems: result.problems } : {}) }, { status: STATUS[result.code], ...noStore });
    }
    // Pays the points now, so the page can show them.
    const gained = body.action === "edit" ? 0 : gameFor(viewer).pay.gained;
    return NextResponse.json({ ok: true, view: result.view, gained }, noStore);
  } catch (error) {
    logApiError("/api/social-plan", error);
    return jsonError("Couldn't save that. Try again.", 500, "SOCIAL_PLAN_FAILED");
  }
}
