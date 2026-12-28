import type { Metadata } from "next";
import Link from "next/link";
import { ContinueToDashboard } from "./continue-to-dashboard";

export const metadata: Metadata = {
  title: "Checkout complete",
  robots: { index: false, follow: false },
};

/** Where every buyer goes next: the sign-in page, which goes straight on when they are already signed in. */
const NEXT_HREF = "/login?next=/dashboard";

/**
 * Where Stripe can send a buyer after checkout: /checkout/complete?session_id={CHECKOUT_SESSION_ID}.
 * It confirms the checkout with the server for Google Ads and moves on by itself. The page says
 * nothing about the plan or the buyer, because anyone holding the address can open it.
 */
export default async function CheckoutCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const raw = (await searchParams).session_id;
  const sessionId = (Array.isArray(raw) ? raw[0] : raw) ?? null;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16 text-slate-900">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-700">Checkout complete</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#13254a]">Thank you. Let&rsquo;s open your dashboard</h1>
      <p className="mt-4 text-base text-slate-700">Sign in with the same email you used at checkout. This page moves on by itself in a few seconds.</p>
      <Link
        href={NEXT_HREF}
        className="mt-8 inline-flex items-center justify-center rounded-full bg-violet-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800"
      >
        Continue to my dashboard
      </Link>
      <ContinueToDashboard sessionId={sessionId} href={NEXT_HREF} />
    </main>
  );
}
