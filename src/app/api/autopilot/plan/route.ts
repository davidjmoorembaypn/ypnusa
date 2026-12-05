import { getSession } from "@/lib/auth";
import { classifyRisk } from "@/lib/ai/website-autopilot";
import { getAiProvider } from "@/lib/ai/provider";
import { saveAutopilotRun } from "@/lib/db";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { generateId } from "@/lib/id";
import { rateLimit } from "@/lib/rate-limit";
import { AREA_CHANGE_TYPE, AREA_LABEL, reviewSite, storedReview } from "@/lib/website-seo/autopilot-review";
import { cleanPlace, contextForUser, readLastWebsiteCheck, saveWebsiteCheck, updateWebsiteCheck } from "@/lib/website-seo/officer";
import { runWebsiteCheck, WebsiteCheckError } from "@/lib/website-seo/run";
import { getWordPressAutopilotStatus } from "@/lib/wordpress";
import type { AutopilotRunRecord } from "@/lib/types";

/**
 * Website Autopilot review: checks the real page at the address the officer gives (the same free
 * check as Website SEO, sharing its limits), then Cerebro reviews what the page says on the
 * deeper-thinking model and rewrites only what holds it back, with before and after for a preview.
 * Logs one run-history entry. Never changes the website.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Same limits as the website check (src/app/api/website-seo/route.ts), sharing its counters. */
const FREE_DAILY_CHECKS = 3;
const PAID_HOURLY_CHECKS = 15;
const LEAD_GOALS = new Set(["buyer", "seller", "refinance", "all"]);

/** The officer's last review, so a review Cerebro ran in chat opens here with its preview. */
export async function GET() {
  const session = await getSession();
  if (!session) return jsonError("Sign in to use Website Autopilot.", 401, "UNAUTHENTICATED");
  const last = readLastWebsiteCheck(session.sub);
  return jsonOk({ review: storedReview(last), reviewedAt: last?.autopilotReviewedAt ?? null });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Sign in to use Website Autopilot.", 401, "UNAUTHENTICATED");
  const paid = isPaidEntitlement(resolveEntitlement(session));

  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Enter your website address.", 400, "INVALID_BODY");
  const body = parsed.data;
  const url = typeof body.url === "string" && body.url.trim() ? body.url.trim() : typeof body.pageLabel === "string" ? body.pageLabel.trim() : "";
  if (!url) return jsonError("Enter your website address, for example yourname.com.", 400, "INVALID_URL");

  const limited = paid
    ? rateLimit(`website-seo:${session.sub}`, PAID_HOURLY_CHECKS, 60 * 60_000)
    : rateLimit(`website-seo-free:${session.sub}`, FREE_DAILY_CHECKS, 24 * 60 * 60_000);
  if (!limited.ok) {
    return jsonError(
      paid
        ? "You've reviewed a lot of pages this hour. Please try again in a little while."
        : `The Free plan includes ${FREE_DAILY_CHECKS} website reviews a day. Try again tomorrow, or upgrade for more.`,
      429,
      "RATE_LIMITED",
      { headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

  const place = cleanPlace(body.city, body.state);
  const leadGoal = typeof body.leadGoal === "string" && LEAD_GOALS.has(body.leadGoal) ? body.leadGoal : undefined;

  try {
    const context = contextForUser(session.sub, place);
    const report = await runWebsiteCheck(url, { mode: "full", context });
    saveWebsiteCheck(session.sub, { url: report.url, city: place.city, state: place.state, report, email: session.email });
    const review = await reviewSite({ report, context, leadGoal, provider: getAiProvider() });
    updateWebsiteCheck(session.sub, { autopilotReview: review, autopilotReviewedAt: new Date().toISOString() });

    const now = new Date().toISOString();
    const run: AutopilotRunRecord = {
      id: generateId("autopilot_run"),
      userId: session.sub,
      pageType: "landing_page",
      pageLabel: review.url,
      createdAt: now,
      score: review.score,
      summaryForMlo: review.summary,
      autoAppliedCount: 0,
      needsApprovalCount: 0,
      changeCount: review.changes.length,
      topChanges: review.changes.slice(0, 5).map((change) => ({
        id: generateId("autopilot"),
        title: AREA_LABEL[change.area],
        changeType: AREA_CHANGE_TYPE[change.area],
        riskLevel: classifyRisk(AREA_CHANGE_TYPE[change.area], change.after),
        status: "proposed",
        expectedBenefit: change.why,
      })),
      dryRun: true,
      wordpressLive: getWordPressAutopilotStatus().enabled,
    };
    saveAutopilotRun(run);
    return jsonOk({ review, runId: run.id, paid });
  } catch (error) {
    if (error instanceof WebsiteCheckError) return jsonError(error.message, 422, error.code);
    logApiError("/api/autopilot/plan", error);
    return jsonError("Something went wrong reviewing that page. Please try again.", 500, "AUTOPILOT_REVIEW_FAILED");
  }
}
