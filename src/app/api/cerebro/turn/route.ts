import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { governedCerebroEnabled, runGovernedTurn } from "@/lib/cerebro/service";
import { stripClientIdentity } from "@/lib/cerebro/sessionContext";
import { isRecord, jsonError, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One message plus small fields; anything larger is refused before it is read in full. */
const MAX_BODY_BYTES = 32 * 1024;

/**
 * POST /api/cerebro/turn { message } — one governed Cerebro turn for the signed-in loan officer.
 * Who is asking and on which plan come from the session only; identity fields in the body are dropped.
 * Returns 404 until CEREBRO_ADLC_ENABLED=true.
 */
export async function POST(request: Request) {
  if (!governedCerebroEnabled()) return jsonError("Not found.", 404, "NOT_FOUND");
  const limited = rateLimit(`cerebro-turn:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) return jsonError("Too many messages. Please slow down and try again shortly.", 429, "RATE_LIMITED");
  try {
    const parsed = await parseJsonBodyLimited(request, MAX_BODY_BYTES);
    if (!parsed.ok) return jsonError(parsed.error, parsed.code === "BODY_TOO_LARGE" ? 413 : 400, parsed.code ?? "INVALID_JSON");
    if (!isRecord(parsed.data)) return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    const body = stripClientIdentity(parsed.data);
    const result = await runGovernedTurn(await getSession(), body.message);
    const { httpStatus, ...payload } = result;
    return NextResponse.json({ ok: httpStatus < 400, ...payload }, { status: httpStatus });
  } catch (error) {
    logApiError("/api/cerebro/turn", error);
    return jsonError("Cerebro is temporarily unavailable. Please try again.", 500, "CEREBRO_FAILED");
  }
}
