import { getSession } from "@/lib/auth";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { FIX_FOR_CHECK, FREE_FIX_KINDS, fixItForMe, FixUnavailableError } from "@/lib/website-seo/fix-it";
import { contextForUser, readLastWebsiteCheck, storedReport } from "@/lib/website-seo/officer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * "Fix it for me" for one problem on the officer's last website check. Body: { checkId }.
 * Returns ready-to-copy text or code; nothing is changed on the officer's website.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("Authentication required.", 401, "UNAUTHORIZED");
  const paid = isPaidEntitlement(resolveEntitlement(session));

  const parsed = await parseJsonBody(request);
  if (!parsed.ok || !isRecord(parsed.data) || typeof parsed.data.checkId !== "string") {
    return jsonError("Choose a problem to fix.", 400, "INVALID_BODY");
  }
  const checkId = parsed.data.checkId;
  const kind = FIX_FOR_CHECK[checkId];
  if (!kind) return jsonError("There's no ready-made fix for this one. Ask Cerebro below to walk you through it.", 400, "NO_FIX");
  if (!paid && !FREE_FIX_KINDS.has(kind)) {
    return jsonError("This fix is part of the paid plans. The page title and description fixes are free.", 402, "UPGRADE_REQUIRED");
  }

  const limited = paid
    ? rateLimit(`website-seo-fix:${session.sub}`, 40, 60 * 60_000)
    : rateLimit(`website-seo-fix-free:${session.sub}`, 10, 24 * 60 * 60_000);
  if (!limited.ok) {
    return jsonError("You've asked for a lot of fixes. Please try again a little later.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(limited.retryAfter) },
    });
  }

  const last = readLastWebsiteCheck(session.sub);
  const report = storedReport(last);
  if (!last || !report) return jsonError("Check your website first.", 400, "NO_CHECK");

  try {
    const fix = await fixItForMe({ checkId, report, context: contextForUser(session.sub, { city: last.city, state: last.state }) });
    return jsonOk({ fix });
  } catch (error) {
    if (error instanceof FixUnavailableError) return jsonError(error.message, 422, "NO_FIX");
    logApiError("website-seo/fix", error);
    return jsonError("Something went wrong writing that fix. Please try again.", 500, "FIX_FAILED");
  }
}
