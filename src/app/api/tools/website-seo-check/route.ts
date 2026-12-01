import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { cleanPlace, presentPublicReport } from "@/lib/website-seo/officer";
import { runWebsiteCheck, WebsiteCheckError } from "@/lib/website-seo/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Free public website SEO check (/tools/website-seo-check). Body: { url, city?, state? }.
 * The light check: the page itself and Google's mobile speed score. No account needed.
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, {
    scope: "website-seo-public",
    limit: 3,
    windowMs: 60 * 60_000,
    message: "You've run 3 free checks this hour. Create a free account for more, or try again later.",
  });
  if (limited) return limited;
  // A ceiling across everyone, so the free tool can't be used to flood other sites.
  const global = rateLimit("website-seo-public:all", 150, 60 * 60_000);
  if (!global.ok) {
    return jsonError("The free checker is busy right now. Please try again in a few minutes.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(global.retryAfter) },
    });
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Enter your website address.", 400, "INVALID_BODY");
  const body = parsed.data;
  if (typeof body.url !== "string" || !body.url.trim()) return jsonError("Enter your website address.", 400, "INVALID_URL");
  const place = cleanPlace(body.city, body.state);

  try {
    const report = await runWebsiteCheck(body.url, { mode: "light", context: place });
    return jsonOk({ report: presentPublicReport(report, new Date().toISOString()) });
  } catch (error) {
    if (error instanceof WebsiteCheckError) return jsonError(error.message, 422, error.code);
    logApiError("tools/website-seo-check", error);
    return jsonError("Something went wrong checking that website. Please try again.", 500, "CHECK_FAILED");
  }
}
