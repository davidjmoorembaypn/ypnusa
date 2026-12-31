import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { setAutoEmails } from "@/lib/past-clients/auto-emails";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { on, agreed }: the signed-in officer turns automatic check-in emails on or off. Off works on any plan. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");
  const limited = rateLimit(`past-clients-auto:${session.sub}`, 20, 60_000);
  if (!limited.ok) return jsonError("Too many tries. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  const body = await parseJsonBodyLimited(request, 1_000);
  const data = body.ok && isRecord(body.data) ? body.data : {};
  if (typeof data.on !== "boolean") return jsonError("Pick on or off.", 400, "INVALID");
  if (data.on) {
    const upgrade = requireFeatureOrError(session, "past_clients");
    if (upgrade) return upgrade;
    if (data.agreed !== true) return jsonError("Tick the box first.", 400, "NOT_AGREED");
  }
  try {
    return setAutoEmails(session.sub, data.on) ? jsonOk({}) : jsonError("Finish your profile first.", 400, "NO_PROFILE");
  } catch (cause) {
    logApiError("/api/past-clients/auto POST", cause);
    return jsonError("That didn't save. Please try again.", 503, "NOT_SAVED");
  }
}
