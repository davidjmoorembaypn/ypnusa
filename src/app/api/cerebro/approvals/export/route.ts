import { getSession } from "@/lib/auth";
import { messageLogCsv, officerForEmail } from "@/lib/cerebro-queue";
import { jsonError, logApiError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cerebro/approvals/export
 *
 * The signed-in loan officer's own Cerebro message log as a CSV file: each draft, whether it
 * went out, who approved it and when, and Cerebro's wording when the officer changed it. The
 * officer comes from the session, so nobody can download another officer's log.
 */
export async function GET() {
  const session = await getSession();
  if (!session?.email) return jsonError("Sign in first.", 401, "UNAUTHENTICATED");

  const limited = rateLimit(`cerebro-approvals-export:${session.sub}`, 10, 60_000);
  if (!limited.ok) {
    return jsonError("Too many tries - please wait a moment and try again.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  try {
    const officer = officerForEmail(session.email);
    if (!officer) return jsonError("Finish your profile first.", 409, "NO_OFFICER_PROFILE");
    const day = new Date().toISOString().slice(0, 10);
    return new Response(messageLogCsv(officer), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="cerebro-message-log-${day}.csv"`,
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    logApiError("/api/cerebro/approvals/export", error);
    return jsonError("Couldn't build the file right now. Please try again shortly.", 500, "EXPORT_FAILED");
  }
}
