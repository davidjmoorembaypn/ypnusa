import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { placeCerebroCall, type OutboundResult } from "@/lib/voice/outbound";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REFUSALS: Record<Extract<OutboundResult, { ok: false }>["reason"], [message: string, status: number]> = {
  off: ["Calls from Cerebro aren't switched on yet.", 503],
  no_line: ["Your account doesn't have a Cerebro phone line. It is part of the Exclusive plan.", 402],
  not_found: ["That borrower isn't on your list.", 404],
  no_phone: ["This borrower has no US phone number on file.", 409],
  stopped: ["This number asked us to stop, so Cerebro can't call it.", 409],
  paused: ["This borrower may have asked us to stop. Read their last message first.", 409],
  no_consent: ["This borrower hasn't agreed to calls from an AI voice, so Cerebro can't call. You can call them yourself if they agreed to calls.", 409],
  opted_out: ["This borrower asked not to be called.", 409],
  quiet_hours: ["It's outside calling hours where this borrower lives. Try again later.", 409],
  location_unknown: ["We don't know this borrower's ZIP code, so we can't tell if it's a good time to call.", 409],
  already_called: ["Cerebro already called this borrower today.", 409],
  failed: ["The call didn't go through. Cerebro won't try this borrower again today.", 502],
};

/** POST { leadId }: Cerebro calls one of the signed-in officer's own leads. Off by default. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");
  const limited = rateLimit(`cerebro-call:${session.sub}`, 10, 60_000);
  if (!limited.ok) return jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED");
  const body = await parseJsonBodyLimited(request, 1_000);
  const leadId = body.ok && isRecord(body.data) && typeof body.data.leadId === "string" ? body.data.leadId : "";
  if (!leadId) return jsonError("Choose a borrower first.", 400, "INVALID");
  try {
    const result = await placeCerebroCall({ userId: session.sub, email: session.email }, leadId);
    if (result.ok) return jsonOk({ callId: result.callId });
    const [message, status] = REFUSALS[result.reason];
    return jsonError(message, status, result.reason.toUpperCase());
  } catch (error) {
    logApiError("/api/voice/outbound-trigger", error);
    return jsonError("The call didn't go through. Please try again.", 503, "FAILED");
  }
}
