import { readDb } from "@/lib/db";
import { isDemoOfficer } from "@/lib/crm";
import { escapeHtml, sendEmail } from "@/lib/email";
import { errorCategory } from "@/lib/http";
import { MARKETING_SITE_URL } from "@/lib/site";
import { subscriptionRepository } from "@/lib/repositories";

/**
 * Sends a failed-payment notice to the loan officer whose subscription just
 * bounced. Called fire-and-forget from the invoice.payment_failed Stripe
 * webhook handler — never throws, never retried (the webhook already acks 200).
 *
 * What it sends:
 *   - Plain subject: "Action needed: your YPN USA payment did not go through"
 *   - One-sentence explanation
 *   - Direct link to Stripe's customer billing portal (from the invoice's
 *     hosted_invoice_url, or the generic billing portal as a fallback)
 *   - No rate, no loan decision, no marketing
 *
 * Who gets it: the officer whose subscription matches the Stripe subscription
 * id on the failed invoice. Demo officers are skipped.
 */

const BILLING_PORTAL_FALLBACK = `${MARKETING_SITE_URL}/dashboard/billing`;

export async function notifyPaymentFailed(
  stripeSubscriptionId: string | undefined,
  hostedInvoiceUrl: string | undefined,
): Promise<void> {
  try {
    if (!stripeSubscriptionId) return;

    // Find the subscription, then the officer who owns it.
    const subscriptions = subscriptionRepository();
    const sub = await subscriptions.findByStripeSubscriptionId(stripeSubscriptionId);
    if (!sub || sub.status === "cancelled") return;

    const ownerEmail = sub.ownerEmail?.trim().toLowerCase();
    const ownerLoId = sub.ownerLoId;

    // Try to find the officer record for a name; fall back to a generic greeting.
    const officer = ownerLoId
      ? readDb().loanOfficers.find((o) => o.id === ownerLoId)
      : undefined;

    if (officer && isDemoOfficer(officer)) return;

    const email = ownerEmail ?? officer?.email?.trim().toLowerCase();
    if (!email || !email.includes("@")) return;

    const firstName = officer?.name?.trim().split(/\s+/)[0] || "there";
    const billingUrl = hostedInvoiceUrl ?? BILLING_PORTAL_FALLBACK;
    const subject = "Action needed: your YPN USA payment did not go through";

    const html = `
<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">
  <p style="margin:0 0 14px">Hi ${escapeHtml(firstName)},</p>
  <p style="margin:0 0 14px">
    Your most recent YPN USA payment did not go through. If your ZIP code is
    already locked to you, it stays yours while Stripe retries the charge. A
    ZIP code is only locked once a first payment goes through, so a first
    payment that failed does not hold one. Please update your payment method
    now to avoid any interruption to your service.
  </p>
  <p style="margin:0 0 18px">
    <a href="${escapeHtml(billingUrl)}"
       style="background:#13254a;color:#fff;padding:10px 20px;border-radius:4px;text-decoration:none;font-weight:600;display:inline-block">
      Update payment method →
    </a>
  </p>
  <p style="margin:0 0 14px;font-size:13px;color:#64748b">
    If you already updated your card, you can ignore this email — Stripe will
    retry the charge automatically.
  </p>
  <p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">
    Questions? Reply to this email.<br>
    YPN USA · <a href="${escapeHtml(MARKETING_SITE_URL)}" style="color:#64748b">ypnus.com</a>
  </p>
</div>`.trim();

    await sendEmail({
      to: email,
      subject,
      html,
      fromName: "YPN USA",
    });
  } catch (err) {
    // Swallow — a failed notice must never re-throw into the webhook handler.
    console.error(`[cerebro-payment-failed] notice failed (${errorCategory(err)})`);
  }
}
