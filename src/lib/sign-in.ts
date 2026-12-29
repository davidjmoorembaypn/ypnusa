import { createSession } from "@/lib/auth";
import { entitlementForEmail, upsertAccount } from "@/lib/accounts";
import { adClickFromLoginLink, adClickFromRequest, recordSignupConversion } from "@/lib/ad-conversions";
import { suspensionStatus } from "@/lib/admin-accounts";
import { emitLogin } from "@/lib/events/app-events";
import { CLICK_ID_NAMES, type AdClick } from "@/lib/googleAds";

export type CompleteSignInResult =
  | { ok: true; destination: URL }
  | { ok: false; error: "suspended" | "failed" };

/**
 * Shared last step of every sign-in (emailed link or Google): creates the account on first
 * sign-in, reads the current plan from the Stripe-fed ledger and starts the session.
 * `linkClick` is the ad click saved with an emailed link, used when this browser has none of its own
 * (the link was opened in a mail app or on another device).
 */
export async function completeSignIn(email: string, next: string, origin: string | URL, linkClick?: AdClick): Promise<CompleteSignInResult> {
  const suspension = suspensionStatus({ email });
  if (suspension !== "active") return { ok: false, error: suspension === "suspended" ? "suspended" : "failed" };

  const ownClick = await adClickFromRequest();
  const carriedClick = ownClick ? null : await adClickFromLoginLink(linkClick);
  const account = upsertAccount({ email, source: "email_signup", markLogin: true, adClick: ownClick ?? carriedClick });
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
  // This browser never saw the ad, so the click goes on the address, as it does on an ad landing:
  // the Google tag and our own cookie both read it from there.
  if (carriedClick) for (const name of CLICK_ID_NAMES) if (carriedClick[name]) destination.searchParams.set(name, carriedClick[name]);
  // A brand-new account (created by this sign-in) fires the signup_complete funnel event
  // in the browser; the flag carries no personal data and is removed on arrival.
  if (account.createdAt === account.lastLoginAt) {
    destination.searchParams.set("signup", "1");
    recordSignupConversion(account);
  }
  return { ok: true, destination };
}
