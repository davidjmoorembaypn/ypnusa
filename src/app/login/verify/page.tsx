import type { Metadata } from "next";
import Link from "next/link";
import { AutoSubmitSignIn } from "@/components/auto-submit-sign-in";

export const metadata: Metadata = {
  title: "Confirm sign-in",
  robots: { index: false, follow: false },
};

/**
 * Landing page for the emailed link. The GET itself never signs anyone in (email security
 * scanners pre-open links); the page POSTs the token by itself as soon as it loads, so the
 * person sees no extra step. A token stays usable for a few minutes after first use in case a
 * scanner ran the page first (see consumeLoginToken).
 */
export default async function VerifyLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16 text-slate-900">
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-700">Sign in</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#13254a]">Finish signing in to YPN USA</h1>
      {token ? (
        <AutoSubmitSignIn token={token} />
      ) : (
        <p className="mt-4 text-sm text-slate-600">
          This sign-in link is missing its code. <Link href="/login" className="font-semibold underline">Request a new link</Link>.
        </p>
      )}
    </main>
  );
}
