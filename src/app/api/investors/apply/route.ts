import { INVESTMENT_RANGES, INVESTOR_MESSAGE_MAX } from "@/content/investors";
import { BUSINESS_EMAIL } from "@/lib/author";
import { escapeHtml, sendEmail } from "@/lib/email";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { isValidEmail, optionalText } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const THANKS = "Application sent. David will reply by email.";

/**
 * POST /api/investors/apply: emails the application to the business inbox. Nothing is stored here,
 * so unlike the other forms the visitor is told when the email could not be sent.
 */
export async function POST(request: Request) {
  const limited = enforceRateLimit(request, { scope: "investors-apply", limit: 5, message: "Too many requests. Please wait a minute and try again." });
  if (limited) return limited;
  const overall = rateLimit("investors-apply:all", 30, 60 * 60_000);
  if (!overall.ok) {
    return jsonError(`We can't take more applications this hour. Please email ${BUSINESS_EMAIL}.`, 429, "RATE_LIMITED", { headers: { "Retry-After": String(overall.retryAfter) } });
  }
  try {
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code);
    if (!isRecord(parsed.data)) return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    const body = parsed.data;
    // A hidden box people never see. Only a form-filling bot writes in it.
    if (typeof body.fax2 === "string" && body.fax2.trim()) return jsonOk({ message: THANKS });

    const name = optionalText(body.name, 120);
    const email = optionalText(body.email, 160);
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!name || !email || !message) return jsonError("Please add your name, email and a message.", 400, "MISSING_FIELDS");
    if (!isValidEmail(email)) return jsonError("Enter a valid email address.", 400, "INVALID_EMAIL");
    if (message.length > INVESTOR_MESSAGE_MAX) return jsonError(`Please keep your message to ${INVESTOR_MESSAGE_MAX} characters or fewer.`, 400, "MESSAGE_TOO_LONG");
    const phone = optionalText(body.phone, 40);
    const range = INVESTMENT_RANGES.find((r) => r === body.range);

    const sent = await sendEmail({
      to: BUSINESS_EMAIL,
      subject: "New investor application — YPN USA",
      replyTo: email,
      html: `<h2>New investor application</h2>
        <p>Name: ${escapeHtml(name)}</p>
        <p>Email: ${escapeHtml(email)}</p>
        ${phone ? `<p>Phone: ${escapeHtml(phone)}</p>` : ""}
        <p>Investment range: ${escapeHtml(range ?? "Not given")}</p>
        <p>Message:</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p>
        <p>From https://ypnus.com/investors. This application is not saved anywhere else.</p>`,
    });
    if (!sent.sent) return jsonError(`Your application couldn't be sent. Please email ${BUSINESS_EMAIL} instead.`, 502, "EMAIL_FAILED");
    return jsonOk({ message: THANKS });
  } catch (error) {
    logApiError("/api/investors/apply", error);
    return jsonError(`Your application couldn't be sent. Please email ${BUSINESS_EMAIL} instead.`, 500, "APPLICATION_FAILED");
  }
}
