import { readChatSession } from "@/lib/db";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { shareWithAgent } from "@/lib/partner-agents";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { sessionId, wording }: the buyer pressed yes to the wording on their screen. Every condition is checked again here. */
export async function POST(request: Request) {
  const limited = rateLimit(`open-house-share:${clientKey(request)}`, 5, 60 * 60_000);
  if (!limited.ok) return jsonError("Too many tries. Please try again later.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  const body = await parseJsonBodyLimited(request, 4_000);
  if (!body.ok || !isRecord(body.data) || typeof body.data.sessionId !== "string" || typeof body.data.wording !== "string") return jsonError("Please try again.", 400, "INVALID");
  try {
    if (await shareWithAgent(readChatSession(body.data.sessionId.slice(0, 160)), body.data.wording)) return jsonOk({});
    return jsonError("That didn't go through, so nothing was shared. Please try again.", 409, "NOT_SHARED");
  } catch (error) {
    logApiError("/api/open-house/share", error);
    return jsonError("That didn't go through, so nothing was shared. Please try again.", 503, "NOT_SHARED");
  }
}
