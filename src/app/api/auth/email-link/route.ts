import { adClickFromRequest } from "@/lib/ad-conversions";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { getSiteOrigin } from "@/lib/request-host";
import { sendSignInEmail } from "@/lib/sign-in-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { email, next? } — emails a one-time sign-in link. Works for new and existing
 * emails alike (a first sign-in creates a free account), and answers the same way either
 * way so the form can't be used to find out who has an account.
 */
export async function POST(request: Request) {
  // The per-email cap in issueLoginToken stops one inbox being flooded; these stop one caller
  // (or many) from using the form to mail a long list of other people's addresses.
  const TOO_MANY = "Too many sign-in requests. Please wait a little and try again.";
  const limited =
    enforceRateLimit(request, { scope: "auth-email-link", limit: 5, message: TOO_MANY }) ??
    enforceRateLimit(request, { scope: "auth-email-link-hour", limit: 20, windowMs: 60 * 60_000, message: TOO_MANY });
  if (limited) return limited;
  const overall = rateLimit("auth-email-link:all", 300, 60 * 60_000);
  if (!overall.ok) {
    return jsonError(TOO_MANY, 429, "RATE_LIMITED", { headers: { "Retry-After": String(overall.retryAfter) } });
  }

  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code);
    const body = isRecord(parsed.data) ? parsed.data : {};

    const origin = await getSiteOrigin();
    const issued = await sendSignInEmail(body.email, body.next, origin, await adClickFromRequest());
    if (!issued.ok) {
      if (issued.code === "INVALID_EMAIL") return jsonError("Enter a valid email address.", 400, issued.code);
      return jsonError("Too many sign-in links for this email. Try again in an hour.", 429, issued.code);
    }

    if (!issued.sent) {
      if (process.env.NODE_ENV !== "production") {
        // Local development without an email provider: hand the link back so it can be tested.
        return jsonOk({ sent: false, devLink: issued.link });
      }
      logApiError("/api/auth/email-link", new Error(issued.reason ?? "Email not sent."));
      return jsonError("We couldn't send the sign-in email right now. Please try again shortly.", 503, "EMAIL_UNAVAILABLE");
    }
    return jsonOk({ sent: true });
  } catch (error) {
    logApiError("/api/auth/email-link", error);
    return jsonError("Sign-in link could not be created.", 500, "EMAIL_LINK_FAILED");
  }
}
