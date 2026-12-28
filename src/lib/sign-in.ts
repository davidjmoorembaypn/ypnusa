import { createSession } from "@/lib/auth";
import { entitlementForEmail, upsertAccount } from "@/lib/accounts";
import { adClickFromRequest, recordSignupConversion } from "@/lib/ad-conversions";
import { suspensionStatus } from "@/lib/admin-accounts";
import { emitLogin } from "@/lib/events/app-events";

export type CompleteSignInResult =
  | { ok: true; destination: URL }
  | { ok: false; error: "suspended" | "failed" };

/**
 * Shared last step of every sign-in (emailed link or Google): creates the account on first
 * sign-in, reads the current plan from the Stripe-fed ledger and starts the session.
 */
export async function completeSignIn(email: string, next: string, origin: string | URL): Promise<CompleteSignInResult> {
  const suspension = suspensionStatus({ email });
  if (suspension !== "active") return { ok: false, error: suspension === "suspended" ? "suspended" : "failed" };

  const account = upsertAccount({ email, source: "email_signup", markLogin: true, adClick: await adClickFromRequest() });
  const entitlement = entitlementForEmail(account.email);
  await createSession({
    sub: account.id,
    email: account.email,
    role: account.role,
    tier: entitlement.tier,
    subscriptionStatus: entitlement.subscriptionStatus,
  });
  emitLogin(account.id);
  const destination = new URL(next, origin);
  // A brand-new account (created by this sign-in) fires the signup_complete funnel event
  // in the browser; the flag carries no personal data and is removed on arrival.
  if (account.createdAt === account.lastLoginAt) {
    destination.searchParams.set("signup", "1");
    recordSignupConversion(account);
  }
  return { ok: true, destination };
}
