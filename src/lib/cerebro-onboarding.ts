import { readDb } from "@/lib/db";
import { isDemoOfficer } from "@/lib/crm";
import { escapeHtml, sendEmail } from "@/lib/email";
import { MARKETING_SITE_URL } from "@/lib/site";
import { runCerebroWeeklyMarketing, isoWeek } from "@/lib/cerebro-weekly-run";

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

function buildWelcomeEmail(officerName: string, zip: string): { subject: string; html: string } {
  const first = officerName.trim().split(/\s+/)[0] || "there";
  const subject = `Welcome to YPN USA, ${first} — your ZIP ${zip} is locked`;
  const approvalsUrl = escapeHtml(dashboardUrl("/approvals"));
  const borrowersUrl = escapeHtml(dashboardUrl("/borrowers"));
  const dashboard = escapeHtml(dashboardUrl());

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">
  <p style="margin:0 0 14px">Hi ${escapeHtml(first)},</p>
  <p style="margin:0 0 14px">
    ZIP code <strong>${escapeHtml(zip)}</strong> is yours — exclusively. No other loan officer
    on YPN USA can claim it while your plan is active.
  </p>
  <p style="margin:0 0 8px"><strong>Cerebro is already working for you.</strong> In the next few minutes it will
    draft your first marketing kit — a social post, a Google Business Profile update, and a
    nurture email — and place them in your approval queue. Review them, edit anything you
    want, and approve what you like.</p>
  <p style="margin:0 0 14px">
    <a href="${approvalsUrl}" style="color:#13254a;font-weight:600">Review your first drafts →</a>
  </p>
  <p style="margin:0 0 8px"><strong>Three things to do first:</strong></p>
  <ol style="margin:0 0 14px;padding-left:20px">
    <li style="margin:0 0 6px">
      <a href="${escapeHtml(dashboardUrl("/profile"))}" style="color:#13254a">Complete your profile</a>
      — your name, NMLS ID, company, state licenses and a headshot. Cerebro uses this to
      personalise every draft it writes for you.
    </li>
    <li style="margin:0 0 6px">
      <a href="${escapeHtml(dashboardUrl("/gbp"))}" style="color:#13254a">Connect your Google Business Profile</a>
      — Cerebro will keep it updated for you each week.
    </li>
    <li style="margin:0 0 6px">
      <a href="${borrowersUrl}" style="color:#13254a">Check your borrower pipeline</a>
      — any leads who chatted or filled in a form are already there.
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
 * owning officer, sends a welcome email, and kicks off their first weekly
 * marketing run. Fire-and-forget — never awaited by the fulfillment path.
 */
export async function scheduleCerebroOnboarding(
  userId: string | undefined,
  zip: string,
): Promise<void> {
  try {
    if (!userId) return;
    const officer = readDb().loanOfficers.find((o) => o.id === userId);
    if (!officer || isDemoOfficer(officer) || !officer.email?.includes("@")) return;

    // Welcome email — always goes out regardless of CEREBRO_WEEKLY_RUN_ENABLED.
    const email = buildWelcomeEmail(officer.name, zip);
    await sendEmail({
      to: officer.email,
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
