"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { buildEmbedSnippet } from "@/lib/embed-branding";
import { MARKETING_SITE_URL } from "@/lib/site";
import { trackCalculatorEmbedCopied } from "@/lib/conversion-events";
import { track } from "@/lib/track";

const FIELD = "mt-1 min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base text-slate-900";

/**
 * "Get My Free Embed Code": once a loan officer has typed their name and NMLS # into the calculator
 * preview, they can trade their email for the copy-paste snippet of /embed/calculator carrying
 * that branding. The email is saved as a lead (source embed_calculator) only with the consent box
 * ticked, and the snippet appears straight away.
 */
export function EmbedCodeOffer({ name, nmls, source }: { name: string; nmls: string; source: string }) {
  const emailId = useId();
  const consentId = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");

  const code = useMemo(
    () =>
      buildEmbedSnippet({
        origin: MARKETING_SITE_URL,
        path: "/embed/calculator",
        height: 980,
        title: `Mortgage calculator from ${name}`,
        branding: { company: name, nmls },
        brandingParam: "name",
        creditPath: "/",
        creditText: "Powered by YPN USA",
      }),
    [name, nmls],
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter your work email, like name@company.com.");
      return;
    }
    if (!consent) {
      setError("Tick the box so we can email you your code.");
      return;
    }
    setState("sending");
    setError("");
    try {
      const response = await fetch("/api/demo-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          workEmail: email.trim(),
          role: "Loan officer",
          message: `Asked for the embeddable calculator. NMLS #${nmls}.`,
          source: "embed_calculator",
          consent: true,
        }),
        signal: AbortSignal.timeout(20_000),
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setState("error");
        setError(typeof body?.error === "string" ? body.error : "That didn't go through. Check your email and try again.");
        return;
      }
      setState("done");
      track("embed_calculator_code_requested", { source });
    } catch {
      setState("error");
      setError("That didn't go through. Check your connection and try again.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
      trackCalculatorEmbedCopied(source, true);
      track("embed_code_copied", { widget: "calculator", branded: true, source });
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied("idle"), 2000);
  }

  if (state === "done") {
    return (
      <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
        <p className="text-sm font-semibold text-emerald-950">Your free calculator is ready. Paste this into your website or a Realtor partner&rsquo;s site:</p>
        <textarea
          readOnly
          aria-label="Calculator embed code"
          value={code}
          rows={5}
          onFocus={(e) => e.currentTarget.select()}
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void copy()}
            className="min-h-[44px] rounded-full bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800"
          >
            {copied === "done" ? "Copied" : copied === "failed" ? "Select the code and copy it" : "Copy embed code"}
          </button>
          <a href={`/embed/calculator?${new URLSearchParams({ name, nmls })}`} target="_blank" rel="noopener" className="text-sm font-semibold text-violet-800 underline">
            Preview it
          </a>
        </div>
        <p className="mt-2 text-xs text-slate-700">Use only your own name and NMLS #. You stay responsible for your advertising and disclosures.</p>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          track("embed_calculator_offer_open", { source });
        }}
        className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-full bg-violet-800 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-violet-900"
      >
        Get My Free Embed Code →
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 rounded-2xl border border-violet-200 bg-violet-50/60 p-4" noValidate>
      <p className="text-sm font-semibold text-slate-900">Put this calculator, with your name and NMLS #, on your own site. Free, no plan needed.</p>
      <div>
        <label htmlFor={emailId} className="block text-sm font-semibold text-slate-700">
          Work email
        </label>
        <input
          id={emailId}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={FIELD}
        />
      </div>
      <label htmlFor={consentId} className="flex items-start gap-2 text-xs leading-5 text-slate-800">
        <input
          id={consentId}
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-violet-700"
        />
        <span>
          Yes, YPN USA may email me about my calculator and send occasional tips and offers for loan officers. I can unsubscribe anytime. See our{" "}
          <Link href="/privacy-policy" className="underline">
            privacy policy
          </Link>
          .
        </span>
      </label>
      <button
        type="submit"
        disabled={state === "sending"}
        aria-busy={state === "sending"}
        className="min-h-[48px] rounded-full bg-violet-800 px-6 py-3 text-sm font-bold text-white hover:bg-violet-900 disabled:opacity-50"
      >
        {state === "sending" ? "Getting your code…" : "Get My Free Embed Code"}
      </button>
      <p role="alert" className="text-xs text-rose-700">
        {error}
      </p>
    </form>
  );
}
