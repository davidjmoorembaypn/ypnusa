"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

function noopSubscribe(): () => void {
  return () => {};
}

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    // Private browsing: just show it.
    return false;
  }
}

/**
 * The landing right after checkout: confirms the plan and ZIP code went through and gives the
 * three things to do next. Shown for a few days after a new plan starts, until dismissed.
 */
export function WelcomeAfterPayment({
  planId,
  planName,
  trialing,
  zip,
  hasBorrowerPage,
}: {
  planId: string;
  planName: string;
  trialing: boolean;
  zip?: string;
  hasBorrowerPage: boolean;
}) {
  const storageKey = `ypn-welcome-dismissed:${planId}`;
  const [dismissedNow, setDismissedNow] = useState(false);
  const dismissedBefore = useSyncExternalStore(
    noopSubscribe,
    () => readDismissed(storageKey),
    () => false,
  );

  if (dismissedNow || dismissedBefore) return null;

  function dismiss() {
    setDismissedNow(true);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // Nothing to remember it in; it hides for this visit.
    }
  }

  const steps = [
    hasBorrowerPage
      ? { label: "Share your borrower page: requests from it go straight to you", href: "/dashboard/tools#borrower-page" }
      : { label: "Finish your profile so your borrower page goes live", href: "/onboarding?step=profile" },
    { label: "Work through your Google local checklist, one step at a time", href: "/dashboard/tools#local-checklist" },
    { label: "Ask Cerebro what to do first in your market", href: "#cerebro-chat" },
  ];

  return (
    <section
      aria-labelledby="welcome-title"
      className="mt-6 rounded-3xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
            {trialing ? "Trial started" : "Payment received"}
          </p>
          <h2 id="welcome-title" className="mt-1 text-xl font-semibold">
            Welcome to {planName}
            {zip && !trialing ? `. ZIP code ${zip} is locked to you.` : "."}
          </h2>
          {trialing ? (
            <p className="mt-1 text-sm">Your ZIP code locks to you at your first payment.</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          Hide
        </button>
      </div>
      <ol className="mt-4 space-y-2 text-sm">
        {steps.map((step, index) => (
          <li key={step.label}>
            <Link href={step.href} className="flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-3 font-semibold hover:bg-white">
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs text-white">
                {index + 1}
              </span>
              {step.label}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
