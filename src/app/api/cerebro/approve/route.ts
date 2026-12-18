import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { decidePendingAction, governedCerebroEnabled } from "@/lib/cerebro/service";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/cerebro/approve { actionId, signature, decision: "approve" | "reject" }
 *
 * Verifies the HMAC signature, that the action belongs to the signed-in user, that it has not
 * expired and has not been used, then runs what was signed (never anything sent in this request).
 */
export async function POST(request: Request) {
  if (!governedCerebroEnabled()) return jsonError("Not found.", 404, "NOT_FOUND");
  const limited = rateLimit(`cerebro-approve:${clientKey(request)}`, 20, 60_000);
  if (!limited.ok) return jsonError("Too many requests. Please try again shortly.", 429, "RATE_LIMITED");
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code ?? "INVALID_JSON");
    if (!isRecord(parsed.data)) return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    const result = await decidePendingAction(await getSession(), {
      actionId: parsed.data.actionId,
      signature: parsed.data.signature,
      decision: parsed.data.decision ?? "approve",
    });
    if (!result.ok) return jsonError(result.message, result.httpStatus, result.code);
    return NextResponse.json({ ok: true, decision: result.decision, executed: result.executed, message: result.message });
  } catch (error) {
    logApiError("/api/cerebro/approve", error);
    return jsonError("The approval could not be processed. Nothing was done.", 500, "APPROVE_FAILED");
  }
}
