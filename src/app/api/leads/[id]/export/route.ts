import { getSession } from "@/lib/auth";
import { exportLead } from "@/lib/handoff/lead-export";
import { jsonError, logApiError } from "@/lib/http";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/leads/{id}/export?format=json|mismo: one of the signed-in officer's own leads as a file.
 * The officer comes from the session. Another officer's lead reads as not found.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return jsonError("Sign in to export a lead.", 401, "UNAUTHENTICATED");
  // The same paid feature as sending leads to a CRM.
  const upgrade = requireFeatureOrError(session, "calendar_and_crm");
  if (upgrade) return upgrade;
  const limited = rateLimit(`lead-export:${session.sub}`, 60, 60_000);
  if (!limited.ok) return jsonError("Too many exports at once. Wait a moment and try again.", 429, "RATE_LIMITED");

  const format = new URL(request.url).searchParams.get("format") ?? "json";
  if (format !== "json" && format !== "mismo") return jsonError("Pick json or mismo.", 400, "INVALID_FORMAT");
  try {
    const { id } = await params;
    const file = exportLead({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" }, id, format);
    if (!file) return jsonError("That borrower isn't in your list.", 404, "NOT_FOUND");
    return new Response(file.body, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    logApiError("/api/leads/[id]/export", error);
    return jsonError("Couldn't make that file. Try again.", 500, "EXPORT_FAILED");
  }
}
