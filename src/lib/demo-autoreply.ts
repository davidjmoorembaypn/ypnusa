import { readDb, writeDb } from "@/lib/db";
import { escapeHtml, sendEmail } from "@/lib/email";
import { getPublicBusinessProfile } from "@/lib/local-seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { checkLedgerTerritory } from "@/lib/territory-ledger";
import type { DemoRequestRecord } from "@/lib/types";

/**
 * The automatic answer to a demo request. Nobody books a call: the requester gets one email,
 * straight away, with the self-serve demo (/demo: talk to Cerebro as a borrower would, see what
 * it does, check a ZIP code) and the free sign-up link.
 *
 * One email per request, never a series. It answers the request the person just made, so it
 * says only what they asked about and carries the business's postal address. Contact-page
 * messages and newsletter sign-ups are not demo requests and get nothing.
 *
 * The send is recorded only when the mail provider accepted it. A failed first send is retried
 * by the dispatch tick (see retryDemoEmails), a few times, only for requests whose first send was
 * attempted, so switching this on never emails requests that came in before it.
 */

/** Sources whose submissions are not demo requests. */
const NOT_DEMO_SOURCES = new Set(["contact_page", "mlo_hub_briefing", "embed_calculator", "lo_income_calculator"]);
const MAX_ATTEMPTS = 4;
const RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isDemoRequestSource(source: string | undefined): boolean {
  return !NOT_DEMO_SOURCES.has(source ?? "");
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
    `<p style="margin:0">David Moore<br>YPN USA, NMLS #${escapeHtml(business.nmlsId ?? "787257")}</p>`,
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
    if (!request || !isDemoRequestSource(request.source)) return false;
    if (request.demoEmailSentAt) return true;
    const zipOpen = request.zip ? checkLedgerTerritory(request.zip).available : null;
    const email = buildDemoEmail(request, zipOpen);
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
      isDemoRequestSource(request.source) &&
      !request.demoEmailSentAt &&
      (request.demoEmailAttempts ?? 0) > 0 &&
      (request.demoEmailAttempts ?? 0) < MAX_ATTEMPTS &&
      now.getTime() - Date.parse(request.createdAt) < RETRY_WINDOW_MS,
  );
  let sent = 0;
  for (const request of due) if (await sendDemoEmail(request.id, send, now)) sent += 1;
  return sent;
}
