import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { recordFeedback } from "@/lib/cerebro/service";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/cerebro/feedback { auditId, feedback: "up" | "down" | null } — a thumbs rating on the signed-in user's own audit entry. */
export async function POST(request: Request) {
  const limited = rateLimit(`cerebro-feedback:${clientKey(request)}`, 60, 60_000);
  if (!limited.ok) return jsonError("Too many requests. Please try again shortly.", 429, "RATE_LIMITED");
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code ?? "INVALID_JSON");
    if (!isRecord(parsed.data)) return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    const result = await recordFeedback(await getSession(), { auditId: parsed.data.auditId, feedback: parsed.data.feedback });
    if (!result.ok) return jsonError("That rating could not be saved.", result.httpStatus, result.code);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logApiError("/api/cerebro/feedback", error);
    return jsonError("That rating could not be saved.", 500, "FEEDBACK_FAILED");
  }
}
