import { checkoutConversionFor, markConversionSent, signupConversionFor } from "@/lib/ad-conversions";
import { getSession } from "@/lib/auth";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tells the browser which Google Ads conversion to send, if any, and hears back once it has.
 * The amount and the transaction id always come from the server's own records or from Stripe.
 *   { type: "signup" }                       the signed-in loan officer's new account
 *   { type: "checkout", sessionId }          a finished Stripe checkout
 *   either one with { sent: true }           Google's library has sent it
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, { scope: "google-ads-conversion", limit: 30, message: "Too many requests. Try again in a minute." });
  if (limited) return limited;
  const parsed = await parseJsonBodyLimited(request, 1000);
  if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code);
  const body = isRecord(parsed.data) ? parsed.data : {};
  const noStore = { headers: { "Cache-Control": "no-store" } };
  try {
    if (body.type === "signup") {
      const session = await getSession();
      if (!session) return jsonOk({ status: "none" }, noStore);
      if (body.sent === true) {
        markConversionSent({ accountId: session.sub });
        return jsonOk({ status: "none" }, noStore);
      }
      return jsonOk({ ...signupConversionFor(session.sub) }, noStore);
    }
    if (body.type === "checkout" && typeof body.sessionId === "string") {
      if (body.sent === true) {
        markConversionSent({ sessionId: body.sessionId });
        return jsonOk({ status: "none" }, noStore);
      }
      return jsonOk({ ...(await checkoutConversionFor(body.sessionId)) }, noStore);
    }
    return jsonError("type must be signup or checkout.", 400, "INVALID_REQUEST");
  } catch (error) {
    logApiError("/api/google-ads/conversion", error);
    return jsonError("Could not check the conversion.", 500, "CONVERSION_CHECK_FAILED");
  }
}
