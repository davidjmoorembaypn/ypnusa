import { getSession } from "@/lib/auth";
import { getAiProvider } from "@/lib/ai/provider";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { anotherVersion, type ReviewArea } from "@/lib/website-seo/autopilot-review";
import { contextForUser, readLastWebsiteCheck, storedReport } from "@/lib/website-seo/officer";

/** Other versions of one rewrite from the officer's last reviewed page. Body: { area, url, avoid? }. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FREE_DAILY_REWRITES = 10;
const AREAS = new Set<ReviewArea>(["title", "description", "h1", "intro", "cta"]);

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");
  // Paid plans get an hourly allowance; the Free plan a small daily one, in line with its 3 reviews a day.
  const paid = session.role === "admin" || isPaidEntitlement(resolveEntitlement(session));
  const limited = paid
    ? rateLimit(`autopilot-rewrite:${session.sub}`, 20, 60 * 60_000)
    : rateLimit(`autopilot-rewrite-free:${session.sub}`, FREE_DAILY_REWRITES, 24 * 60 * 60_000);
  if (!limited.ok) {
    const message = paid
      ? "That's a lot of versions for one hour. Please try again shortly."
      : `The Free plan includes ${FREE_DAILY_REWRITES} extra versions a day. Try again tomorrow, or upgrade for more.`;
    return jsonError(message, 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }
  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Invalid request.", 400, "INVALID_BODY");
  const area = parsed.data.area as ReviewArea;
  if (!AREAS.has(area)) return jsonError("Unknown part of the page.", 400, "INVALID_AREA");
  const avoid = Array.isArray(parsed.data.avoid)
    ? parsed.data.avoid.filter((item): item is string => typeof item === "string").map((item) => item.slice(0, 700)).slice(0, 10)
    : [];

  const last = readLastWebsiteCheck(session.sub);
  const report = storedReport(last);
  if (!last || !report) return jsonError("Review your page first.", 400, "NO_REVIEW");
  // Rewrites come from the page on screen: if another page was checked since, ask for a fresh review.
  const url = typeof parsed.data.url === "string" ? parsed.data.url : "";
  if (url && url !== report.finalUrl && url !== report.url && url !== last.url) {
    return jsonError("You've checked another page since this review. Review this page again for new versions.", 409, "REVIEW_CHANGED");
  }
  try {
    const versions = await anotherVersion({
      area,
      report,
      context: contextForUser(session.sub, { city: last.city, state: last.state }),
      provider: getAiProvider(),
      avoid,
    });
    return jsonOk({ area, versions });
  } catch (error) {
    logApiError("/api/autopilot/rewrite", error);
    return jsonError("Couldn't write another version. Please try again.", 500, "REWRITE_FAILED");
  }
}
