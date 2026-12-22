"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[app-error-boundary]", {
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16 text-slate-900">
      <section className="mx-auto flex max-w-2xl flex-col gap-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-lg shadow-slate-900/10">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-violet-800">
          YPN USA
        </p>
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold text-slate-900">This page didn&rsquo;t load.</h1>
          <p className="text-base leading-7 text-slate-700">
            Nothing you saved was lost. Tap Try again, or go back to your dashboard. If it keeps happening, email{" "}
            <a href="mailto:support@ypnus.com" className="font-semibold text-violet-800 underline">
              support@ypnus.com
            </a>{" "}
            and we&rsquo;ll fix it.
          </p>
        </div>
        {error.digest ? (
          <p className="text-xs text-slate-600">Reference: {error.digest}</p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="w-fit rounded-full bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            Try again
          </button>
          <Link
            href="/dashboard"
            className="w-fit rounded-full border border-slate-400 px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
          >
            Back to dashboard
          </Link>
        </div>
      </section>
    </main>
  );
}
