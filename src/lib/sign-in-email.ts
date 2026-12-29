import { escapeHtml, sendEmail } from "@/lib/email";
import { issueLoginToken } from "@/lib/email-login";
import type { AdClick } from "@/lib/googleAds";

export type SignInEmailResult =
  | { ok: true; sent: true }
  | { ok: true; sent: false; link: string; reason?: string }
  | { ok: false; code: "INVALID_EMAIL" | "RATE_LIMITED" };

/**
 * Issues a one-time sign-in link and emails it. Used by the sign-in form and by the owner's
 * "send sign-in link" button on /admin/accounts. When the email can't be sent, the link comes
 * back to the caller, which decides whether it may show it (only ever in development).
 * `adClick` is the visitor's own Google ad click; the owner's button never passes one.
 */
export async function sendSignInEmail(email: unknown, next: unknown, origin: string, adClick?: AdClick | null): Promise<SignInEmailResult> {
  const issued = issueLoginToken(email, next, Date.now(), adClick);
  if (!issued.ok) return issued;
  const link = `${origin}/login/verify?token=${encodeURIComponent(issued.token)}`;
  const sent = await sendEmail({
    to: issued.email,
    subject: "Your YPN USA sign-in link",
    html: `<p>Here is your sign-in link for YPN USA. It expires in 15 minutes, and you'll stay signed in on this device for 30 days.</p>
<p><a href="${escapeHtml(link)}">Sign in to YPN USA</a></p>
<p>If you didn't ask for this, you can ignore this email.</p>`,
  });
  if (sent.sent) return { ok: true, sent: true };
  return { ok: true, sent: false, link, reason: sent.reason };
}
