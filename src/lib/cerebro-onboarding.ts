import { readDb } from "@/lib/db";
import { findZipOwnerSubscription, isDemoOfficer, PLACEHOLDER_OFFICER_NAME } from "@/lib/crm";
import { escapeHtml, sendEmail } from "@/lib/email";
import { MARKETING_SITE_URL } from "@/lib/site";
import { normalizeEmail } from "@/lib/accounts";
import { cerebroWeeklyRunEnabled, runCerebroWeeklyMarketing } from "@/lib/cerebro-weekly-run";

/**
 * Cerebro onboarding: fires once when a loan officer's first ZIP code is locked
 * (checkout or first real payment). Sends a welcome email and immediately runs
 * their first weekly marketing draft so their approval queue has something in it
 * on day one.
 *
 * Idempotent guard: the weekly run's ISO-week guard prevents a double-run if
 * the ZIP-lock fires twice (e.g. checkout + first_payment for a trial).
 *
 * Off silently when CEREBRO_WEEKLY_RUN_ENABLED is not set — the welcome email
 * still goes out, only the marketing drafts are skipped.
 *
 * Never throws: errors are logged and swallowed so a failed onboarding email
 * never rolls back a successful payment.
 */

function dashboardUrl(path = "") {
  return `${MARKETING_SITE_URL}/dashboard${path}`;
}

export function buildWelcomeEmail(officerName: string, zip: string, draftsOn = cerebroWeeklyRunEnabled()): { subject: string; html: string } {
  // An officer who hasn't filled in a profile yet has a placeholder name: never greet them by it.
  const name = officerName.trim() === PLACEHOLDER_OFFICER_NAME ? "" : officerName.trim();
  const first = name.split(/\s+/)[0] || "there";
  const subject = `${name ? `Welcome to YPN USA, ${first}` : "Welcome to YPN USA"}: your ZIP code ${zip} is locked`;
  const approvalsUrl = escapeHtml(dashboardUrl("/approvals"));
  const borrowersUrl = escapeHtml(dashboardUrl("/borrowers"));
  const dashboard = escapeHtml(dashboardUrl());

  // The first drafts only exist when the weekly marketing run is switched on; never promise them otherwise.
  const drafts = draftsOn
    ? `
  <p style="margin:0 0 8px"><strong>Cerebro is already working for you.</strong> In the next few minutes it will
    draft your first marketing kit (a social post, a Google Business Profile update and a
    nurture email) and place it in your approval queue. Review it, edit anything you
    want, and approve what you like.</p>
  <p style="margin:0 0 14px">
    <a href="${approvalsUrl}" style="color:#13254a;font-weight:600">Review your first drafts →</a>
  </p>`
    : "";

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">
  <p style="margin:0 0 14px">Hi ${escapeHtml(first)},</p>
  <p style="margin:0 0 14px">
    ZIP code <strong>${escapeHtml(zip)}</strong> is yours. No other loan officer
    on YPN USA can claim it while your plan is active.
  </p>
${drafts}
  <p style="margin:0 0 8px"><strong>Three things to do first:</strong></p>
  <ol style="margin:0 0 14px;padding-left:20px">
    <li style="margin:0 0 6px">
      <a href="${escapeHtml(`${MARKETING_SITE_URL}/onboarding`)}" style="color:#13254a">Complete your profile</a>
      with your name, NMLS ID, phone and photo. They appear on your borrower page and in
      follow-up.
    </li>
    <li style="margin:0 0 6px">
      <a href="${escapeHtml(dashboardUrl("/google-profile"))}" style="color:#13254a">Open your Google Business Profile kit</a>
      for a weekly post and review replies, written for you to use.
    </li>
    <li style="margin:0 0 6px">
      <a href="${borrowersUrl}" style="color:#13254a">Check your borrower pipeline</a>
      for anyone who has chatted or filled in a form.
    </li>
  </ol>
  <p style="margin:18px 0 14px">
    <a href="${dashboard}" style="background:#13254a;color:#fff;padding:10px 20px;border-radius:4px;text-decoration:none;font-weight:600;display:inline-block">Open your dashboard</a>
  </p>
  <p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">
    Questions? Reply to this email — we read every one.<br>
    YPN USA · <a href="${escapeHtml(MARKETING_SITE_URL)}" style="color:#64748b">ypnus.com</a>
  </p>
</div>`.trim();

  return { subject, html };
}

/**
 * Called once when a ZIP code is newly locked for a subscription. Looks up the
 * owning officer (or the checkout email), sends a welcome email, and kicks off their first weekly
 * marketing run. Fire-and-forget — never awaited by the fulfillment path.
 */
export async function scheduleCerebroOnboarding(
  userId: string | undefined,
  zip: string,
): Promise<void> {
  try {
    const officer = userId ? readDb().loanOfficers.find((o) => o.id === userId) : undefined;
    if (officer && isDemoOfficer(officer)) return;
    // Most buyers pay before they ever sign in, so there is no officer record yet. Fall back to the
    // email they used at checkout, or they would pay and hear nothing.
    const to = normalizeEmail(officer?.email) ?? normalizeEmail(findZipOwnerSubscription(zip)?.ownerEmail);
    if (!to) return;

    // Welcome email — always goes out regardless of CEREBRO_WEEKLY_RUN_ENABLED.
    const email = buildWelcomeEmail(officer?.name ?? "", zip, Boolean(officer) && cerebroWeeklyRunEnabled());
    await sendEmail({
      to,
      subject: email.subject,
      html: email.html,
      fromName: "Cerebro at YPN USA",
    });

    // First weekly marketing run — respects the CEREBRO_WEEKLY_RUN_ENABLED flag.
    // The ISO-week guard on runCerebroWeeklyMarketing makes this idempotent: if
    // the weekly timer already ran for this officer this week, this is a no-op.
    await runCerebroWeeklyMarketing(new Date());
  } catch (err) {
    // Log but never throw — a failed onboarding email must not roll back a payment.
    console.error(
      "[cerebro-onboarding] failed for userId",
      userId,
      err instanceof Error ? err.message : err,
    );
  }
}
