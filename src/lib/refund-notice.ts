import { BUSINESS_EMAIL } from "@/lib/author";
import { escapeHtml, sendEmail, type SendEmailResult } from "@/lib/email";

/**
 * Tells the owner when a refund needs a person: the plan ended here but Stripe is still billing it,
 * or the refund could not be tied to one plan. Without this the only trace is a server log line.
 */
export function notifyOwnerOfRefund(input: {
  /** The Stripe page to open: the subscription still billing, or the customer when the plan is unknown. */
  stripePath: `subscriptions/${string}` | `customers/${string}`;
  kind: "still_billing" | "plan_not_found";
  reason: string;
}): Promise<SendEmailResult> {
  const stillBilling = input.kind === "still_billing";
  const link = `https://dashboard.stripe.com/${input.stripePath}`;
  return sendEmail({
    to: BUSINESS_EMAIL,
    subject: stillBilling ? "Action needed: cancel a refunded plan in Stripe" : "Action needed: check a refund in Stripe",
    html: `
<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">
  <p style="margin:0 0 14px">${
    stillBilling
      ? "A customer was refunded in full. Their plan has ended on ypnus.com and any ZIP code it held is open again, but Stripe did not cancel it, so Stripe would charge them again."
      : "A customer with a live plan was refunded in full, but the site could not tell which plan the payment was for. Nothing was cancelled."
  }</p>
  <p style="margin:0 0 14px"><a href="${escapeHtml(link)}">Open it in Stripe</a> and cancel the plan there.</p>
  <p style="margin:0;color:#475569">Reason: ${escapeHtml(input.reason)}</p>
</div>`,
  });
}
