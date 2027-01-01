import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DevLoginForm } from "@/components/dev-login-form";
import { EmailLoginForm } from "@/components/email-login-form";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { googleSignInConfigured } from "@/lib/google-signin";
import { safeNextPath } from "@/lib/email-login";
import { parseSignupEntry } from "@/lib/funnel-events";
import { signupZipFromParams } from "@/lib/checkout";
import { MARKETING_SITE_URL } from "@/lib/site";
import { websiteCheckPartnerFromSignup } from "@/lib/website-check-campaign";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
  // Every /login?next=... variant points at the one sign-in page, so crawlers group them.
  alternates: { canonical: "/login" },
};

const ERROR_MESSAGES: Record<string, string> = {
  expired: "That sign-in link expired. Enter your email for a fresh one.",
  used: "That sign-in link was already used. Enter your email for a fresh one.",
  suspended: "This account is paused. Email support@ypnus.com and we'll sort it out.",
  invalid: "That sign-in link isn't valid. Enter your email for a fresh one.",
  failed: "We couldn't sign you in just now. Please try again.",
  rate: "Too many sign-in attempts. Wait a minute, then try again.",
  google: "Google sign-in didn't work just now. Try again, or use your email below.",
  google_expired: "That Google sign-in took too long. Tap Continue with Google again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(Array.isArray(params.next) ? params.next[0] : params.next);
  const errorKey = Array.isArray(params.error) ? params.error[0] : params.error;
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] : undefined;

  const isSignup = next === "/onboarding" || next.startsWith("/onboarding?");
  const signupParams = isSignup ? new URL(next, MARKETING_SITE_URL).searchParams : null;
  const signupSource = signupParams ? parseSignupEntry(signupParams.get("signup_entry")) ?? "account" : undefined;
  const signupPartner = signupParams ? websiteCheckPartnerFromSignup(signupParams) : undefined;
  const signupZip = signupZipFromParams(signupSource, signupParams);

  // Already signed in (for example coming back from Stripe checkout): go straight on, no second sign-in.
  if (!errorKey && (await getSession())) redirect(next);
  // Stripe sends every buyer here with next=/dashboard after checkout.
  const showGoogle = googleSignInConfigured();
  const afterCheckout = (Array.isArray(params.next) ? params.next[0] : params.next) === "/dashboard";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16 text-slate-900">
      <Link href="/" className="text-sm font-semibold text-[#13254a] hover:underline">&larr; YPN USA home</Link>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-amber-700">
        {isSignup ? "Free account" : "Sign in"}
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#13254a]">
        {isSignup ? "Create your free account" : "Sign in to YPN USA"}
      </h1>
      <p className="mt-4 text-sm leading-6 text-slate-600">
        {showGoogle
          ? "One tap with Google, or get a sign-in link by email. New here? Either way creates your free account."
          : "Enter your email and we'll send you a sign-in link. If you're new, the same link creates your free account."}{" "}
        You stay signed in on this device for 30 days.
      </p>
      {isSignup && signupZip && (
        <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold leading-6 text-emerald-950">
          ZIP code {signupZip} is open. Create your free account to start your Cerebro growth profile for it — it
          isn&apos;t reserved for you until your first payment on a paid plan.
        </p>
      )}
      {isSignup && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-800">
          <p className="font-semibold">Free account. No card required.</p>
          <p className="mt-1">
            Build your Cerebro growth profile and preview borrower intake. Live lead delivery and a ZIP code lock start with your first payment on a{" "}
            <Link href="/pricing" className="font-semibold underline">
              paid plan
            </Link>{" "}
            (from $99/mo).
          </p>
        </div>
      )}
      {afterCheckout && (
        <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
          <span className="font-semibold">Just paid?</span> Sign in with the same email you used at checkout, and your
          plan and ZIP code will be waiting on your dashboard.
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          {errorMessage}
        </p>
      )}
      {showGoogle && (
        <>
          <GoogleSignInButton next={next} signupSource={signupSource} signupPartner={signupPartner} />
          <div className="mt-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
            <span className="h-px flex-1 bg-slate-200" />
            or use any email
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        </>
      )}
      <EmailLoginForm next={next} signupSource={signupSource} signupPartner={signupPartner} />
      {isSignup && (
        <p className="mt-3 text-xs leading-5 text-slate-500">
          After you sign up we may send a few short emails about getting started. Every one has an unsubscribe link.
        </p>
      )}
      <p className="mt-4 text-xs leading-5 text-slate-500">
        By continuing you agree to the{" "}
        <Link href="/terms-of-service" className="underline">
          Terms of Service
        </Link>{" "}
        and acknowledge the{" "}
        <Link href="/privacy-policy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-6 text-sm leading-6 text-slate-600">
        Trouble signing in?{" "}
        <a href="mailto:support@ypnus.com" className="font-medium text-[#13254a] underline">
          Contact support
        </a>
        .
      </p>

      {process.env.NODE_ENV !== "production" && <DevLoginForm next={next} />}
    </main>
  );
}
