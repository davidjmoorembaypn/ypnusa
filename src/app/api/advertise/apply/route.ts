import { submitSponsorApplication } from "@/lib/admin-controls";
import { escapeHtml, notifyOwnerOfLead } from "@/lib/email";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { isValidEmail } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const THANKS = "Application received. We review every firm before anything is published, and we'll email you.";

/** POST /api/advertise/apply: a law firm asks for a listing. Saved as pending; never public until the owner approves it. */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, { scope: "advertise-apply", limit: 5, message: "Too many requests. Please wait a minute and try again." });
  if (limited) return limited;
  const overall = rateLimit("advertise-apply:all", 30, 60 * 60_000);
  if (!overall.ok) {
    return jsonError("We're getting a lot of applications right now. Please try again later.", 429, "RATE_LIMITED", { headers: { "Retry-After": String(overall.retryAfter) } });
  }
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code);
    if (!isRecord(parsed.data)) return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    const body = parsed.data;
    // A hidden box people never see. Only a form-filling bot writes in it.
    if (typeof body.fax2 === "string" && body.fax2.trim()) return jsonOk({ message: THANKS });
    const { firmName, attorneyName, officeCity, officeState, website, blurb, area, plan, barNumber, barState, contactEmail, contactPhone } = body;
    const result = submitSponsorApplication({
      id: "", firmName, attorneyName, officeCity, officeState, website, blurb, area, plan, barNumber, barState, contactEmail, contactPhone, confirmed: body.confirmed === true,
    });
    if (!result.ok) return jsonError(result.message, 400, "NOT_ACCEPTED");
    if (result.saved) {
      const replyTo = String(contactEmail ?? "").trim();
      const line = (label: string, value: unknown) => `<p>${label}: ${escapeHtml(String(value ?? "").slice(0, 300))}</p>`;
      void notifyOwnerOfLead({
        kind: "sponsor_application",
        replyTo: isValidEmail(replyTo) ? replyTo : undefined,
        summaryHtml: `<h2>A law firm applied to advertise</h2>${line("Firm", firmName)}${line("Attorney", attorneyName)}${line("Placement", plan)}${line("Area", area)}<p>Review it at https://ypnus.com/admin/sponsors. Nothing is public until you approve it.</p>`,
      }).catch((error) => logApiError("/api/advertise/apply email", error));
    }
    return jsonOk({ message: THANKS });
  } catch (error) {
    logApiError("/api/advertise/apply", error);
    return jsonError("Your application couldn't be saved. Please try again in a minute.", 500, "APPLICATION_FAILED");
  }
}
