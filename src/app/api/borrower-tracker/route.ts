import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { trackerViewFor, updateTrackedBorrower } from "@/lib/borrower-tracker";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** GET /api/borrower-tracker: the signed-in officer's borrowers with stage, note and follow-up day. */
export async function GET() {
  const session = await getSession();
  if (!session) return jsonError("Sign in to see your borrowers.", 401, "UNAUTHENTICATED");
  try {
    const view = trackerViewFor({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" });
    return NextResponse.json({ ok: true, ...view }, noStore);
  } catch (error) {
    logApiError("/api/borrower-tracker", error);
    return jsonError("Couldn't load your borrowers.", 500, "TRACKER_FAILED");
  }
}

/**
 * POST /api/borrower-tracker { leadId, stage?, note?, followUpOn?, resumeOutreach? }
 *
 * Changes one borrower's loan stage, note or follow-up day. The officer comes from the session,
 * never from the request, so one officer can't change another's borrower.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");

  const limited = rateLimit(`borrower-tracker:${session.sub}`, 120, 60_000);
  if (!limited.ok) {
    return jsonError("Too many changes at once - wait a moment and try again.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Nothing to change.", 400, "INVALID_BODY");
    const { leadId, stage, note, followUpOn, resumeOutreach } = parsed.data;
    const result = updateTrackedBorrower(
      { userId: session.sub, email: session.email, isAdmin: session.role === "admin" },
      { leadId: typeof leadId === "string" ? leadId : "", stage, note, followUpOn, resumeOutreach },
    );
    if (result.ok) return NextResponse.json({ ok: true, borrower: result.borrower }, noStore);
    if (result.code === "NOT_FOUND") return jsonError(result.error, 404, "NOT_FOUND");
    return jsonError(result.error, 400, "INVALID_BODY");
  } catch (error) {
    logApiError("/api/borrower-tracker", error);
    return jsonError("Couldn't save that change. Try again.", 500, "TRACKER_FAILED");
  }
}
