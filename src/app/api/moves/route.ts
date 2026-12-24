import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { finishMove, gameFor, MOVE_OUTCOMES, moveViewerFor, type MoveOutcome } from "@/lib/moves";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** GET /api/moves: the signed-in officer's open moves and progress. */
export async function GET() {
  const session = await getSession();
  if (!session) return jsonError("Sign in to see your moves.", 401, "UNAUTHENTICATED");
  try {
    return NextResponse.json({ ok: true, state: gameFor(moveViewerFor(session)) }, noStore);
  } catch (error) {
    logApiError("/api/moves", error);
    return jsonError("Couldn't load your moves.", 500, "MOVES_FAILED");
  }
}

/**
 * POST /api/moves { key, outcome }
 *
 * Finishes one of the officer's open moves, or puts it off ("not_now"). The officer comes from the
 * session and the move must be open for them right now, so nobody can finish another's move or
 * earn points for one that isn't there. Never sends a message.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");

  const limited = rateLimit(`moves:${session.sub}`, 60, 60_000);
  if (!limited.ok) {
    return jsonError("Too many taps at once - wait a moment and try again.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Nothing to do.", 400, "INVALID_BODY");
    const { key, outcome } = parsed.data;
    if (typeof key !== "string" || !key || key.length > 240 || !MOVE_OUTCOMES.includes(outcome as MoveOutcome)) {
      return jsonError("Nothing to do.", 400, "INVALID_BODY");
    }
    const result = finishMove(moveViewerFor(session), key, outcome as MoveOutcome);
    if (result.ok) return NextResponse.json({ ok: true, state: result.state }, noStore);
    return jsonError(result.error, result.code === "NOT_FOUND" ? 404 : 400, result.code);
  } catch (error) {
    logApiError("/api/moves", error);
    return jsonError("Couldn't save that. Try again.", 500, "MOVES_FAILED");
  }
}
