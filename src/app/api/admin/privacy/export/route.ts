import { NextResponse } from "next/server";
import { requireAdminSessionOrSecret } from "@/lib/auth";
import { jsonError, logApiError } from "@/lib/http";
import { PrivacyLookupError, exportPrivacyData } from "@/lib/privacy-requests";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/privacy/export?email=...&phone=...
 *   A JSON copy of everything held about one borrower, for a privacy "know" or "copy" request.
 *   Admin session or the configured secret only. Downloaded as a file, never cached.
 */
export async function GET(request: Request) {
  const denied = await requireAdminSessionOrSecret(request);
  if (denied) return denied;
  const limited = enforceRateLimit(request, { scope: "admin-privacy-export", limit: 20, message: "Too many requests - please slow down." });
  if (limited) return limited;

  const params = new URL(request.url).searchParams;
  try {
    const copy = exportPrivacyData({ email: params.get("email") ?? undefined, phone: params.get("phone") ?? undefined });
    return new NextResponse(JSON.stringify(copy, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="ypn-usa-data-copy-${copy.generatedAt.slice(0, 10)}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof PrivacyLookupError) return jsonError(error.message, 400, error.code);
    logApiError("/api/admin/privacy/export", error);
    return jsonError("Could not build the copy.", 500, "PRIVACY_EXPORT_FAILED");
  }
}
