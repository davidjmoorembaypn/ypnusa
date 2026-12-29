import { firstPaymentsCsv, uploadAccess } from "@/lib/ad-first-payments";
import { logApiError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Google Ads collects this file on a schedule with its own username and password. Not found until that password is set. */
export async function GET(request: Request) {
  const limited = enforceRateLimit(request, { scope: "google-ads-first-payments", limit: 10, message: "Too many requests. Try again in a minute." });
  if (limited) return limited;
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  const access = uploadAccess(request.headers.get("authorization"));
  if (access === "off") return new Response("Not found", { status: 404, headers });
  if (access === "denied") {
    return new Response("Sign-in required", { status: 401, headers: { ...headers, "WWW-Authenticate": 'Basic realm="Google Ads upload"' } });
  }
  try {
    return new Response(firstPaymentsCsv(), {
      headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="first-payments.csv"' },
    });
  } catch (error) {
    logApiError("/api/google-ads/first-payments.csv", error);
    return new Response("The file could not be made.", { status: 500, headers });
  }
}
