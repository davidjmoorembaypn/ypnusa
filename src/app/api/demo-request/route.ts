import { addDemoRequestDetails, appendAnalytics, appendDemoRequest } from "@/lib/db";
import { isRecord, jsonError, jsonOk, logApiError, parseJsonBody } from "@/lib/http";
import { generateId } from "@/lib/id";
import { LEAD_MESSAGE_MAX_LENGTH } from "@/lib/lead-sources";
import { enforceRateLimit, rateLimit } from "@/lib/rate-limit";
import { MARKETING_SITE_URL } from "@/lib/site";
import { isValidZip, normalizeZip } from "@/lib/territory";
import { checkLedgerTerritory } from "@/lib/territory-ledger";
import type { DemoRequestRecord } from "@/lib/types";
import { isValidEmail, optionalText } from "@/lib/validation";
import { WAITLIST_SOURCE } from "@/lib/zip-seat";
import { escapeHtml, notifyOwnerOfLead } from "@/lib/email";
import { emailConsentFrom, formFollowupEnabled, isDemoRequestSource, selfServeDemoUrl, sendDemoEmail } from "@/lib/demo-autoreply";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * CORS for ypnus.com marketing forms posting leads directly to this endpoint
 * client-side. Restricted to the marketing origin — not a wildcard.
 */
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": MARKETING_SITE_URL,
  "Access-Control-Allow-Methods": "POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  Vary: "Origin",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  const response = await handlePost(request);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

export async function PATCH(request: Request) {
  const response = await handlePatch(request);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}

/** Team-size choices the short form offers after the first submit. */
const TEAM_SIZES = new Set(["Just me (solo LO)", "2–5 loan officers", "6–20 loan officers", "Whole brokerage / branch"]);

/**
 * Step 2 of the short form (progressive profiling): optional company and team size for an
 * inquiry saved in the last two hours. Never required, never blocks the visitor.
 */
async function handlePatch(request: Request) {
  try {
    const limited = enforceRateLimit(request, {
      scope: "demo-details",
      limit: 5,
      message: "Too many requests — please slow down and try again shortly.",
    });
    if (limited) return limited;

    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code);
    if (!isRecord(parsed.data)) return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");

    const body = parsed.data;
    const id = optionalText(body.id, 80);
    if (!id) return jsonError("Missing inquiry id.", 400, "MISSING_ID");

    const company = optionalText(body.company, 160);
    const teamSize = optionalText(body.monthlyLeadVolume, 40);
    const monthlyLeadVolume = teamSize && TEAM_SIZES.has(teamSize) ? teamSize : undefined;
    if (!company && !monthlyLeadVolume) return jsonError("Nothing to save.", 400, "NO_DETAILS");

    const result = addDemoRequestDetails(id, { company, monthlyLeadVolume });
    if (!result) return jsonError("That inquiry can no longer be updated.", 404, "NOT_FOUND");
    const { record, changed } = result;

    // The first email went out before step 2, so send the owner the added details too.
    // Not awaited and never fails the request (same as the first notification).
    if (changed) {
      void notifyOwnerOfLead({
        kind: "demo_request_details",
        replyTo: record.workEmail,
        summaryHtml: `
        <h2>Details added to a demo request</h2>
        <p><strong>${escapeHtml(record.name)}</strong> (${escapeHtml(record.workEmail)})</p>
        ${record.company ? `<p>Company: ${escapeHtml(record.company)}</p>` : ""}
        ${record.monthlyLeadVolume ? `<p>Team size: ${escapeHtml(record.monthlyLeadVolume)}</p>` : ""}
        ${record.zip ? `<p>ZIP code: ${escapeHtml(record.zip)}</p>` : ""}
      `,
      });
    }

    return jsonOk({ id: record.id, message: "Thanks, that helps us prepare." });
  } catch (error) {
    logApiError("/api/demo-request PATCH", error);
    return jsonError("Details could not be saved.", 500, "DEMO_DETAILS_FAILED");
  }
}

/** Forms that never ask for a ZIP code get a reply about what they did send. */
const NO_ZIP_REPLIES: Readonly<Record<string, string>> = {
  contact_page: "Message sent. We'll be in touch within 1 business day.",
  mlo_hub_briefing: "Thanks, you're on the list.",
  embed_calculator: "Here's your embed code.",
  lo_income_calculator: "Here's your lead plan.",
};

/** First line of the owner's email, so a contact message doesn't read as a demo request. */
function leadHeading(source: string | undefined): string {
  if (source === "contact_page") return "New contact form message";
  if (source === "mlo_hub_briefing") return "New MLO briefing sign-up";
  if (source === "embed_calculator") return "New calculator embed sign-up";
  if (source === "lo_income_calculator") return "New income calculator sign-up";
  if (source === WAITLIST_SOURCE) return "New ZIP code waitlist request";
  return "New demo request";
}

async function handlePost(request: Request) {
  try {
    const limited = enforceRateLimit(request, {
      scope: "demo",
      limit: 5,
      message: "Too many requests — please slow down and try again shortly.",
    });
    if (limited) return limited;
    // One ceiling for all callers: each request stores a record and emails the owner.
    const overall = rateLimit("demo:all", 120, 60 * 60_000);
    if (!overall.ok) {
      return jsonError("We're getting a lot of requests right now. Please try again in a little while.", 429, "RATE_LIMITED", {
        headers: { "Retry-After": String(overall.retryAfter) },
      });
    }

    const parsed = await parseJsonBody(request);
    if (!parsed.ok) {
      return jsonError(parsed.error, 400, parsed.code);
    }

    if (!isRecord(parsed.data)) {
      return jsonError("Request body must be a JSON object.", 400, "INVALID_BODY");
    }

    const body = parsed.data;
    const name = optionalText(body.name, 120);
    const workEmail = optionalText(body.workEmail, 160);
    // Company is optional: the short form asks for it after the first submit (see PATCH).
    const company = optionalText(body.company, 160);

    if (!name || !workEmail) {
      return jsonError("Name and work email are required.", 400, "MISSING_FIELDS");
    }

    if (!isValidEmail(workEmail)) {
      return jsonError("Enter a valid work email address.", 400, "INVALID_EMAIL");
    }

    const zip = normalizeZip(body.zip);
    if (zip && !isValidZip(zip)) {
      return jsonError("Enter a valid 5-digit ZIP code.", 400, "INVALID_ZIP");
    }

    // Refuse, never cut: a cut message would reach the owner missing its end with no sign of it.
    const rawMessage = typeof body.message === "string" ? body.message.trim() : "";
    if (rawMessage.length > LEAD_MESSAGE_MAX_LENGTH) {
      return jsonError(
        `Please shorten your message to ${LEAD_MESSAGE_MAX_LENGTH.toLocaleString("en-US")} characters or fewer (it's ${rawMessage.length.toLocaleString("en-US")} now). Nothing was sent yet.`,
        400,
        "MESSAGE_TOO_LONG",
      );
    }

    const consent = body.consent === true;
    const emailConsent = emailConsentFrom(body);

    const record: DemoRequestRecord = {
      id: generateId("demo"),
      createdAt: new Date().toISOString(),
      name,
      workEmail,
      company: company || undefined,
      phone: optionalText(body.phone, 40),
      role: optionalText(body.role, 80),
      zip: zip || undefined,
      monthlyLeadVolume: optionalText(body.monthlyLeadVolume, 40),
      message: optionalText(body.message, LEAD_MESSAGE_MAX_LENGTH),
      source: optionalText(body.source, 80) ?? "marketing_site",
      status: "new",
      // Not rejected when absent yet: ypnus.com's own marketing forms call this
      // endpoint directly (see CORS_HEADERS above) and may not send this field
      // yet. Captured so it's recorded whenever a caller does send it, without
      // silently breaking live lead capture from callers that don't. See
      // docs/PRODUCTION_LAUNCH_CHECKLIST.md for the follow-up to enforce this
      // once every caller is confirmed to send it.
      consent: consent || undefined,
      consentAt: consent ? new Date().toISOString() : undefined,
      emailConsent: emailConsent || undefined,
      emailConsentAt: emailConsent ? new Date().toISOString() : undefined,
    };

    // This captures interest only. The paid ledger, not seeded demo reservations,
    // determines availability; saving an inquiry must not claim paid exclusivity.
    const territory = zip ? checkLedgerTerritory(zip) : null;
    appendDemoRequest(record);

    appendAnalytics({
      type: "demo_requested",
      payload: {
        demoRequestId: record.id,
        company: record.company,
        zip: record.zip,
        territoryAvailable: territory?.available ?? null,
      },
    });

    // The requester's demo is self-serve: one automatic email with the demo and the free
    // sign-up link, straight away. Not awaited and never fails the request.
    const isDemo = isDemoRequestSource(record.source);
    // One demo email per address a day: the form can't prove the sender owns the address, so a
    // repeat submit must not mail the same person again.
    const demoEmailed = isDemo && rateLimit(`demo-email:${record.workEmail.toLowerCase()}`, 1, 24 * 60 * 60_000).ok;
    if (demoEmailed) void sendDemoEmail(record.id);
    // The other forms (contact, briefing, calculators) get one reply too, while form follow-up is
    // switched on. Once a day per address and form, since the form can't prove who owns it; its
    // own count, so a demo request the same day does not hold back a promised embed code.
    if (!isDemo && formFollowupEnabled() && rateLimit(`form-email:${record.source ?? "form"}:${record.workEmail.toLowerCase()}`, 1, 24 * 60 * 60_000).ok) {
      void sendDemoEmail(record.id);
    }
    const demoNote = demoEmailed
      ? "Your self-serve demo is on its way to your inbox."
      : "We already emailed your self-serve demo today; you can also open it from this page.";

    // Not awaited: this replaces what WordPress's WP Mail SMTP plugin did for
    // WPForms submissions, and must never delay or fail the visitor's response —
    // notifyOwnerOfLead() already degrades to a logged no-op without
    // RESEND_API_KEY configured or if Resend itself errors.
    void notifyOwnerOfLead({
      kind: "demo_request",
      replyTo: record.workEmail,
      summaryHtml: `
        <h2>${escapeHtml(leadHeading(record.source))}</h2>
        <p><strong>${escapeHtml(record.name)}</strong>${record.company ? ` (${escapeHtml(record.company)})` : ""}</p>
        <p>Email: ${escapeHtml(record.workEmail)}</p>
        ${record.phone ? `<p>Phone: ${escapeHtml(record.phone)}</p>` : ""}
        ${record.zip ? `<p>ZIP code: ${escapeHtml(record.zip)} — ${territory?.available ? "available" : territory?.valid ? "already claimed" : territory ? "not in our ZIP code list" : "not checked"}</p>` : ""}
        ${record.role ? `<p>Role: ${escapeHtml(record.role)}</p>` : ""}
        ${record.monthlyLeadVolume ? `<p>Team size: ${escapeHtml(record.monthlyLeadVolume)}</p>` : ""}
        ${record.message ? `<p>Message:</p><p style="white-space:pre-wrap">${escapeHtml(record.message)}</p>` : ""}
        <p>Source: ${escapeHtml(record.source ?? "marketing_site")}</p>
        ${demoEmailed ? "<p>They were emailed the self-serve demo and free sign-up link automatically. Nothing to do unless they reply.</p>" : isDemo ? "<p>This address already got the demo email today, so it was not sent again.</p>" : ""}
      `,
    });

    return jsonOk({
      id: record.id,
      territory: territory
        ? { zip: territory.zip, available: territory.available }
        : null,
      demoUrl: isDemo ? selfServeDemoUrl(record.zip) : undefined,
      message:
        territory && !territory.available
          ? isDemo
            ? `You're on the waitlist for that ZIP code. ${demoNote}`
            : "We've logged your request and added you to the waitlist for that territory."
          : isDemo
            ? `${demoNote} This does not reserve a ZIP code; it locks only when you start a paid plan.`
          : !zip && record.source && Object.hasOwn(NO_ZIP_REPLIES, record.source)
            ? NO_ZIP_REPLIES[record.source]
            : "Your inquiry is saved. This does not reserve a ZIP code. Availability and paid-plan activation must be confirmed before exclusivity begins.",
    });
  } catch (error) {
    logApiError("/api/demo-request", error);
    return jsonError("Demo request could not be saved.", 500, "DEMO_REQUEST_FAILED");
  }
}
