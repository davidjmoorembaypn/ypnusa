import { getSession } from "@/lib/auth";
import { parseVaultFilter, vaultCsv, vaultViewFor } from "@/lib/consent-vault-view";
import { jsonError, logApiError } from "@/lib/http";
import { requireFeatureOrError } from "@/lib/plan-features";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/consent-vault/export: the signed-in officer's own borrowers' consent records as a CSV,
 * with the same filters as the page. The officer comes from the session.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in to download your consent records.", 401, "UNAUTHENTICATED");
  const limited = rateLimit(`consent-vault-export:${session.sub}`, 10, 60_000);
  if (!limited.ok) return jsonError("Too many downloads at once. Wait a moment and try again.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  try {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const view = vaultViewFor({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" }, parseVaultFilter(params));
    // Records someone already has stay theirs to download after a plan ends: they may need them for an audit.
    const upgrade = view.total === 0 ? requireFeatureOrError(session, "consent_vault") : null;
    if (upgrade) return upgrade;
    return new Response(vaultCsv(view), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="consent-records-${view.checkedAt.slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    logApiError("/api/consent-vault/export", error);
    return jsonError("Couldn't make that file. Try again.", 500, "EXPORT_FAILED");
  }
}
