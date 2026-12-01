import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { cleanCompetitorUrls, compareWithCompetitors } from "@/lib/website-seo/competitors";
import { contextForUser, readLastWebsiteCheck, storedReport, updateWebsiteCheck } from "@/lib/website-seo/officer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Compares the officer's last website check with up to 3 competitor sites. Body: { urls }.
 * Each competitor's home page is read once, only when its robots.txt allows it.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");

  const last = readLastWebsiteCheck(session.sub);
  const report = storedReport(last);
  if (!last || !report) return jsonError("Check your own website first, then compare.", 400, "NO_CHECK");

  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Enter up to 3 competitor websites.", 400, "INVALID_BODY");
  const { urls, rejected } = cleanCompetitorUrls(parsed.data.urls, last.url);
  if (urls.length === 0) {
    return jsonError(
      rejected.length
        ? "Enter loan officers' own websites, not your own site or directories like Zillow or Yelp."
        : "Enter up to 3 competitor websites.",
      400,
      "INVALID_URLS",
    );
  }

  const limited = rateLimit(`website-seo-competitors:${session.sub}`, 5, 24 * 60 * 60_000);
  if (!limited.ok) {
    return jsonError("You can compare 5 times a day. Please try again tomorrow.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  try {
    const ctx = contextForUser(session.sub, { city: last.city, state: last.state });
    const comparison = await compareWithCompetitors(report, urls, { city: ctx.city, state: ctx.state });
    const checkedAt = new Date().toISOString();
    updateWebsiteCheck(session.sub, { competitorUrls: urls, competitors: comparison, competitorsCheckedAt: checkedAt });
    return jsonOk({ comparison, checkedAt, rejected });
  } catch (error) {
    logApiError("website-seo/competitors", error);
    return jsonError("Something went wrong comparing those sites. Please try again.", 500, "COMPARE_FAILED");
  }
}
