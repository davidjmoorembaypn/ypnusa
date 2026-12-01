import { getSession } from "@/lib/auth";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import {
  cleanPlace,
  contextForUser,
  presentReport,
  readLastWebsiteCheck,
  saveWebsiteCheck,
  storedReport,
  updateWebsiteCheck,
} from "@/lib/website-seo/officer";
import { runWebsiteCheck, WebsiteCheckError } from "@/lib/website-seo/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Free plan: 3 checks a day. Paid plans: 15 an hour. */
const FREE_DAILY_CHECKS = 3;
const PAID_HOURLY_CHECKS = 15;

/** The signed-in loan officer's last website SEO check. */
export async function GET() {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");
  const paid = isPaidEntitlement(resolveEntitlement(session));
  const last = readLastWebsiteCheck(session.sub);
  const report = storedReport(last);
  return jsonOk({
    last: last && report ? { url: last.url, city: last.city, state: last.state, report: presentReport(report, paid, last.checkedAt) } : null,
    monthlyEmail: last?.monthlyEmail !== false,
    paid,
  });
}

/**
 * Checks the officer's own website. Body: { url, city?, state? }. Reads the public page only;
 * nothing is changed on the officer's site.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");
  const paid = isPaidEntitlement(resolveEntitlement(session));

  const parsedBody = await parseJsonBody(request.clone());
  // { monthlyEmail: boolean } alone turns the monthly re-check email on or off.
  if (parsedBody.ok && isRecord(parsedBody.data) && typeof parsedBody.data.monthlyEmail === "boolean" && !("url" in parsedBody.data)) {
    const updated = updateWebsiteCheck(session.sub, { monthlyEmail: parsedBody.data.monthlyEmail });
    if (!updated) return jsonError("Check your website first, then choose the monthly email.", 400, "NO_CHECK");
    return jsonOk({ monthlyEmail: updated.monthlyEmail !== false });
  }

  const limited = paid
    ? rateLimit(`website-seo:${session.sub}`, PAID_HOURLY_CHECKS, 60 * 60_000)
    : rateLimit(`website-seo-free:${session.sub}`, FREE_DAILY_CHECKS, 24 * 60 * 60_000);
  if (!limited.ok) {
    return jsonError(
      paid
        ? "You've run a lot of checks this hour. Please try again in a little while."
        : `The Free plan includes ${FREE_DAILY_CHECKS} website checks a day. Try again tomorrow, or upgrade for more.`,
      429,
      "RATE_LIMITED",
      { headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data)) return jsonError("Enter your website address.", 400, "INVALID_BODY");
  const body = parsed.data;
  if (typeof body.url !== "string" || !body.url.trim()) return jsonError("Enter your website address.", 400, "INVALID_URL");
  const place = cleanPlace(body.city, body.state);

  try {
    const context = contextForUser(session.sub, place);
    const report = await runWebsiteCheck(body.url, { mode: "full", context });
    const saved = saveWebsiteCheck(session.sub, { url: report.url, city: place.city, state: place.state, report, email: session.email });
    return jsonOk({ report: presentReport(report, paid, saved.checkedAt), paid });
  } catch (error) {
    if (error instanceof WebsiteCheckError) return jsonError(error.message, 422, error.code);
    logApiError("website-seo", error);
    return jsonError("Something went wrong checking that website. Please try again.", 500, "CHECK_FAILED");
  }
}
