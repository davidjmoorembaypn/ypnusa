import { emailOptedOut } from "@/lib/consent";
import { readDb, StoreNotDurableError, writeDb, writeDbDurably } from "@/lib/db";
import { buildEmbedSnippet } from "@/lib/embed-branding";
import { escapeHtml, sendEmail } from "@/lib/email";
import { getPublicBusinessProfile } from "@/lib/local-seo";
import { signValue, verifySignedValue } from "@/lib/session";
import { MARKETING_SITE_URL } from "@/lib/site";
import { checkLedgerTerritory } from "@/lib/territory-ledger";
import type { DemoRequestRecord } from "@/lib/types";
import { WAITLIST_SOURCE } from "@/lib/zip-seat";

/**
 * The automatic answer to a demo request. Nobody books a call: the requester gets one email,
 * straight away, with the self-serve demo (/demo: talk to Cerebro as a borrower would, see what
 * it does, check a ZIP code) and the free sign-up link.
 *
 * One email per request, never a series. It answers the request the person just made, so it
 * says only what they asked about and carries the business's postal address. Contact-page
 * messages and the other forms are not demo requests: they get their own one reply, and only
 * while FORM_FOLLOWUP_ENABLED is on (see formFollowupEnabled).
 *
 * The send is recorded only when the mail provider accepted it. A failed first send is retried
 * by the dispatch tick (see retryDemoEmails), a few times, only for requests whose first send was
 * attempted, so switching this on never emails requests that came in before it.
 */

/** Sources whose submissions are not demo requests. */
const NOT_DEMO_SOURCES = new Set(["contact_page", "mlo_hub_briefing", "embed_calculator", "lo_income_calculator", WAITLIST_SOURCE]);
const MAX_ATTEMPTS = 4;
const RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isDemoRequestSource(source: string | undefined): boolean {
  return !NOT_DEMO_SOURCES.has(source ?? "");
}

/**
 * Follow-up for the other website forms (contact page, growth briefing, calculator embed code,
 * income calculator): one reply to each submission, and for people who ticked the marketing-email
 * box, a place in the loan officer email series (src/lib/mlo-drip.ts). Also the one
 * acknowledgement to a borrower who asks for an equity review.
 *
 * Off unless the server sets FORM_FOLLOWUP_ENABLED=true.
 */
export function formFollowupEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.FORM_FOLLOWUP_ENABLED?.trim().toLowerCase() === "true";
}

/** Forms whose consent box is itself the marketing-email box. */
const EMAIL_CONSENT_BOX_SOURCES = new Set(["embed_calculator", "lo_income_calculator"]);

/** Whether a submission agreed to marketing email, from what the form sent. */
export function emailConsentFrom(body: { emailConsent?: unknown; consent?: unknown; source?: unknown }): boolean {
  if (body.emailConsent === true) return true;
  return body.consent === true && typeof body.source === "string" && EMAIL_CONSENT_BOX_SOURCES.has(body.source);
}

/** Forms for loan officers whose marketing-email box leads to the email series. */
export const FORM_SERIES_SOURCES = new Set(["mlo_hub_briefing", "embed_calculator", "lo_income_calculator"]);

// --- Confirming the address ----------------------------------------------------------------------
// A form cannot prove who owns the address typed into it, so the series starts only after the
// person clicks the confirm link in our one reply. Without the click they get nothing more.

const confirmTokenFor = (requestId: string) => signValue(`form-email-confirm:${requestId}`);

/** The page a person opens; it shows a button, so a link scanner cannot confirm for anyone. */
export function formConfirmUrl(requestId: string): string {
  const params = new URLSearchParams({ r: requestId, t: confirmTokenFor(requestId) });
  return `${MARKETING_SITE_URL}/confirm-email?${params.toString()}`;
}

export type FormConfirmOutcome = "confirmed" | "invalid" | "not_saved";

/** Records the confirm click when the signed link checks out and the form's email box was ticked. */
export function confirmFormEmail(requestId: string, token: string, now: Date = new Date()): FormConfirmOutcome {
  if (!/^[\w-]{1,80}$/.test(requestId) || !token || !verifySignedValue(`form-email-confirm:${requestId}`, token)) return "invalid";
  let found = false;
  try {
    writeDbDurably((db) => {
      const request = db.demoRequests.find((item) => item.id === requestId);
      if (!request || request.emailConsent !== true || !FORM_SERIES_SOURCES.has(request.source ?? "")) return;
      found = true;
      if (!request.emailConfirmedAt) request.emailConfirmedAt = now.toISOString();
    });
  } catch (error) {
    return error instanceof StoreNotDurableError && !found ? "invalid" : "not_saved";
  }
  return found ? "confirmed" : "invalid";
}

const para = (html: string) => `<p style="margin:0 0 14px">${html}</p>`;
const anchor = (href: string, label: string) => `<a href="${escapeHtml(href)}" style="color:#13254a;font-weight:600">${escapeHtml(label)}</a>`;

function wrapReply(first: string, body: string[], reason: string): string {
  const business = getPublicBusinessProfile();
  const address = `${business.streetAddress}, ${business.locality}, ${business.region} ${business.postalCode}`;
  return [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">`,
    para(`Hi ${first},`),
    ...body,
    para(`Questions? Just reply to this email and a person will read it.`),
    `<p style="margin:0">David Moore<br>YPN USA${business.nmlsId ? `, NMLS #${escapeHtml(business.nmlsId)}` : ""}</p>`,
    `<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">${escapeHtml(reason)} If that wasn't you, you can ignore it.<br>`,
    `${escapeHtml(business.name)}, ${escapeHtml(address)}</p>`,
    `</div>`,
  ].join("");
}

/**
 * The one reply to a contact, briefing, embed-code or income-calculator submission, or null for a
 * source that has none. It answers what the person asked for and says nothing about rates,
 * approvals or lead numbers.
 */
export function buildFormReplyEmail(
  request: Pick<DemoRequestRecord, "name" | "source" | "message"> & Partial<Pick<DemoRequestRecord, "id" | "emailConsent" | "emailConfirmedAt">>,
): DemoEmail | null {
  const first = escapeHtml(request.name.trim().split(/\s+/)[0] || "there");
  // Offered only to someone who ticked the form's marketing-email box and has not confirmed yet.
  const askToConfirm = Boolean(request.id && request.emailConsent === true && !request.emailConfirmedAt && FORM_SERIES_SOURCES.has(request.source ?? ""));
  const confirm = askToConfirm
    ? [
        para(`<strong>One more step if you want our emails.</strong> You ticked the box for emails from YPN USA: five short ones over two weeks on how exclusive ZIP codes work, what Cerebro does with a borrower inquiry, and how the plans differ. Confirm this is your address and we will start:`),
        para(anchor(formConfirmUrl(request.id as string), "Yes, send me the emails")),
        para(`If you don't click it, this is the only email you will get.`),
      ]
    : [];
  switch (request.source) {
    case "contact_page":
      return {
        subject: "We got your message",
        html: wrapReply(
          first,
          [
            para(`Thanks for writing to YPN USA. Your message reached us, and a person will reply within 1 business day.`),
            para(`You don't need to do anything else. If it's urgent, reply to this email.`),
          ],
          "You're getting this one email because you sent a message through the contact page on ypnus.com.",
        ),
      };
    case "embed_calculator": {
      const nmls = /NMLS #(\d{3,12})/.exec(request.message ?? "")?.[1];
      const code = buildEmbedSnippet({
        origin: MARKETING_SITE_URL,
        path: "/embed/calculator",
        height: 980,
        title: `Mortgage calculator from ${request.name}`,
        branding: { company: request.name, nmls },
        brandingParam: "name",
        creditPath: "/",
        creditText: "Powered by YPN USA",
      });
      return {
        subject: "Your mortgage calculator embed code",
        html: wrapReply(
          first,
          [
            para(`Here is the code for your free mortgage calculator. Paste it into your website, or a Realtor partner's site, where you want the calculator to appear:`),
            `<pre style="margin:0 0 14px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:12px;line-height:18px;white-space:pre-wrap;word-break:break-all">${escapeHtml(code)}</pre>`,
            para(`It shows the name${nmls ? " and NMLS number" : ""} you entered. To change them, fill in the form again on ${anchor(`${MARKETING_SITE_URL}/`, "ypnus.com")}.`),
            ...confirm,
          ],
          "You're getting this because you asked for the calculator code on ypnus.com.",
        ),
      };
    }
    case "lo_income_calculator":
      return {
        subject: "Your loan officer income plan",
        html: wrapReply(
          first,
          [
            para(`Thanks for using the loan officer income calculator. Your numbers stay on the page, so you can change them and run it again any time:`),
            para(anchor(`${MARKETING_SITE_URL}/tools/loan-officer-income-calculator`, "Open the income calculator")),
            para(`The result is arithmetic on the figures you typed in. It is not a forecast or a promise of leads or income.`),
            para(`If you want to see how YPN USA handles a borrower inquiry, the demo takes about five minutes: ${anchor(selfServeDemoUrl(), "start the demo")}.`),
            ...confirm,
          ],
          "You're getting this because you used the income calculator on ypnus.com and asked for emails.",
        ),
      };
    case "mlo_hub_briefing":
      return {
        subject: "Your YPN USA growth briefing",
        html: wrapReply(
          first,
          [
            para(`Thanks for asking for the loan officer growth briefing.`),
            para(`You can start right away: ${anchor(selfServeDemoUrl(), "try the five-minute demo")}.`),
            ...confirm,
          ],
          "You're getting this because you signed up for the briefing on ypnus.com.",
        ),
      };
    default:
      return null;
  }
}

/** The self-serve demo page, with the requester's ZIP code carried along when they gave one. */
export function selfServeDemoUrl(zip?: string): string {
  return `${MARKETING_SITE_URL}/demo${zip ? `?zip=${encodeURIComponent(zip)}` : ""}`;
}

export function freeSignupUrl(zip?: string): string {
  const next = zip ? `/onboarding?zip=${zip}` : "/onboarding";
  return `${MARKETING_SITE_URL}/login?next=${encodeURIComponent(next)}`;
}

export interface DemoEmail {
  subject: string;
  html: string;
}

export function buildDemoEmail(request: Pick<DemoRequestRecord, "name" | "zip">, zipOpen: boolean | null): DemoEmail {
  const first = escapeHtml(request.name.trim().split(/\s+/)[0] || "there");
  const business = getPublicBusinessProfile();
  const address = `${business.streetAddress}, ${business.locality}, ${business.region} ${business.postalCode}`;
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:#13254a;font-weight:600">${escapeHtml(label)}</a>`;
  const zipLine = request.zip
    ? zipOpen === true
      ? `<p style="margin:0 0 14px">ZIP code ${escapeHtml(request.zip)} is open right now. It becomes yours only when you start a paid plan, and the first loan officer to pay gets it.</p>`
      : zipOpen === false
        ? `<p style="margin:0 0 14px">ZIP code ${escapeHtml(request.zip)} is already taken, so you're on its waitlist. The demo page can show you open ZIP codes nearby.</p>`
        : ""
    : "";
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">`,
    `<p style="margin:0 0 14px">Hi ${first},</p>`,
    `<p style="margin:0 0 14px">Thanks for asking for a demo. You don't need to book a call: your demo is ready now and takes about five minutes.</p>`,
    `<p style="margin:0 0 14px">${link(selfServeDemoUrl(request.zip), "Start your YPN USA demo")}</p>`,
    `<ul style="margin:0 0 14px;padding-left:20px">`,
    `<li style="margin:0 0 6px">Ask Cerebro the questions your borrowers ask and watch it answer, qualify and hand off.</li>`,
    `<li style="margin:0 0 6px">See what Cerebro does for a loan officer today.</li>`,
    `<li style="margin:0 0 6px">Check whether your ZIP code is open.</li>`,
    `</ul>`,
    zipLine,
    `<p style="margin:0 0 14px">When you're ready, the free account takes a minute and needs no card: ${link(freeSignupUrl(request.zip), "start free")}.</p>`,
    `<p style="margin:0 0 14px">Questions? Just reply to this email.</p>`,
    `<p style="margin:0">David Moore<br>YPN USA${business.nmlsId ? `, NMLS #${escapeHtml(business.nmlsId)}` : ""}</p>`,
    `<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">You're getting this one email because you asked for a demo on ypnus.com. If that wasn't you, you can ignore it.<br>`,
    `${escapeHtml(business.name)}, ${escapeHtml(address)}</p>`,
    `</div>`,
  ].join("");
  return { subject: "Your YPN USA demo is ready", html };
}

type Send = typeof sendEmail;

/**
 * Sends the demo email for one stored request, once. Returns true when it has gone out (now or
 * before). Never throws.
 */
export async function sendDemoEmail(demoRequestId: string, send: Send = sendEmail, now: Date = new Date()): Promise<boolean> {
  try {
    const request = readDb().demoRequests.find((item) => item.id === demoRequestId);
    if (!request) return false;
    const isDemo = isDemoRequestSource(request.source);
    // The other forms get their reply only while form follow-up is switched on.
    if (!isDemo && !formFollowupEnabled()) return false;
    if (request.demoEmailSentAt) return true;
    const zipOpen = isDemo && request.zip ? checkLedgerTerritory(request.zip).available : null;
    const email = isDemo ? buildDemoEmail(request, zipOpen) : buildFormReplyEmail(request);
    if (!email) return false;
    const result = await send({
      to: request.workEmail,
      subject: email.subject,
      html: email.html,
      replyTo: getPublicBusinessProfile().email,
      fromName: "David Moore at YPN USA",
    });
    writeDb((db) => {
      const record = db.demoRequests.find((item) => item.id === demoRequestId);
      if (!record) return;
      record.demoEmailAttempts = (record.demoEmailAttempts ?? 0) + 1;
      if (result.sent) record.demoEmailSentAt = now.toISOString();
    });
    if (!result.sent) console.error(`[demo-email] ${demoRequestId} not sent: ${result.reason ?? "unknown"}`);
    return result.sent;
  } catch (error) {
    console.error("[demo-email] failed", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Retries demo emails whose first send failed: recent requests only, a few tries each. */
export async function retryDemoEmails(send: Send = sendEmail, now: Date = new Date()): Promise<number> {
  const due = readDb().demoRequests.filter(
    (request) =>
      // A form reply is only ever attempted while form follow-up is on, so attempts > 0 below
      // already means "this one was meant to go out".
      !request.demoEmailSentAt &&
      (request.demoEmailAttempts ?? 0) > 0 &&
      (request.demoEmailAttempts ?? 0) < MAX_ATTEMPTS &&
      now.getTime() - Date.parse(request.createdAt) < RETRY_WINDOW_MS,
  );
  let sent = 0;
  for (const request of due) if (await sendDemoEmail(request.id, send, now)) sent += 1;
  // The same rule for equity acknowledgements: only ones already tried, recent, a few tries each.
  const dueAcks = readDb().propertyEvaluations.filter(
    (record) =>
      !record.ackEmailSentAt &&
      (record.ackEmailAttempts ?? 0) > 0 &&
      (record.ackEmailAttempts ?? 0) < MAX_ATTEMPTS &&
      now.getTime() - Date.parse(record.createdAt) < RETRY_WINDOW_MS,
  );
  for (const record of dueAcks) if (await sendEquityAckEmail(record.id, send, now)) sent += 1;
  return sent;
}

/** What a borrower gets after asking for an equity review: one plain acknowledgement, nothing else. */
export function buildEquityAckEmail(name: string): DemoEmail {
  const first = escapeHtml(name.trim().split(/\s+/)[0] || "there");
  return {
    subject: "We got your home equity review request",
    html: wrapReply(
      first,
      [
        para(`Thanks for asking YPN USA for a review of your home equity snapshot. Your request reached us, and we will reply by email.`),
        para(`The figures on the page are an illustration from the numbers you entered. They are not an appraisal, a credit decision, a commitment to lend or an offer of loan terms.`),
      ],
      "You're getting this one email because you asked for a review on ypnus.com.",
    ),
  };
}

/**
 * Sends the acknowledgement for one stored equity review request, once, while form follow-up is
 * on. Recorded only when the mail provider accepted it. Never throws.
 */
export async function sendEquityAckEmail(evaluationId: string, send: Send = sendEmail, now: Date = new Date()): Promise<boolean> {
  try {
    if (!formFollowupEnabled()) return false;
    const record = readDb().propertyEvaluations.find((item) => item.id === evaluationId);
    if (!record || record.contactConsent !== true) return false;
    if (record.ackEmailSentAt) return true;
    // Someone who unsubscribed under this address gets nothing more, this note included.
    if (emailOptedOut(readDb(), record.email)) return false;
    const email = buildEquityAckEmail(record.name);
    const result = await send({ to: record.email, subject: email.subject, html: email.html, replyTo: getPublicBusinessProfile().email, fromName: "David Moore at YPN USA" });
    writeDb((db) => {
      const stored = db.propertyEvaluations.find((item) => item.id === evaluationId);
      if (!stored) return;
      stored.ackEmailAttempts = (stored.ackEmailAttempts ?? 0) + 1;
      if (result.sent) stored.ackEmailSentAt = now.toISOString();
    });
    if (!result.sent) console.error(`[equity-ack] ${evaluationId} not sent: ${result.reason ?? "unknown"}`);
    return result.sent;
  } catch (error) {
    console.error("[equity-ack] failed", error instanceof Error ? error.message : error);
    return false;
  }
}
