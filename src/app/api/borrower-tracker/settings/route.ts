import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { updateTrackerSettings } from "@/lib/borrower-tracker";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/borrower-tracker/settings { inContractEmails?, partnerOffers?, dailyRecap?, reviewUrl? }
 *
 * The signed-in officer turns their in-contract emails, or the partner line in them, on or off.
 * The officer comes from the session, never from the request.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");

  const limited = rateLimit(`borrower-tracker-settings:${session.sub}`, 30, 60_000);
  if (!limited.ok) {
    return jsonError("Too many changes at once - wait a moment and try again.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Nothing to change.", 400, "INVALID_BODY");
    const result = updateTrackerSettings(
      { userId: session.sub, email: session.email, isAdmin: session.role === "admin" },
      { inContractEmails: parsed.data.inContractEmails, partnerOffers: parsed.data.partnerOffers, dailyRecap: parsed.data.dailyRecap, reviewUrl: parsed.data.reviewUrl },
    );
    if (result.ok) return NextResponse.json({ ok: true, settings: result.settings }, { headers: { "Cache-Control": "no-store" } });
    if (result.code === "NO_PROFILE") return jsonError(result.error, 409, "NO_OFFICER_PROFILE");
    return jsonError(result.error, 400, "INVALID_BODY");
  } catch (error) {
    logApiError("/api/borrower-tracker/settings", error);
    return jsonError("Couldn't save that. Try again.", 500, "TRACKER_SETTINGS_FAILED");
  }
}
