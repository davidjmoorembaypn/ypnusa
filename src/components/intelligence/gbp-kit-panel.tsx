"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { GBP_POST_TOPICS } from "@/lib/gbp-kit-topics";
import { Card, ErrorNote } from "./dashboard-shell";

type Kind = "post" | "review_reply" | "description";

interface Draft {
  draft: string;
  length: number;
  limit: number;
  warnings: string[];
}

const GOOGLE_PROFILE_URL = "https://business.google.com/";
const field =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-violet-500 focus:outline-none";
const labelText = "block text-sm font-semibold text-slate-800";

function DraftResult({ result, where }: { result: Draft | null; where: string }) {
  const [copied, setCopied] = useState(false);
  if (!result) return null;
  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4" aria-live="polite">
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-900">{result.draft}</p>
      <p className="mt-2 text-xs text-slate-600">
        {result.length} of {result.limit} characters
      </p>
      {result.warnings.length ? (
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          <p className="font-semibold">Fix before you post</p>
          <ul className="mt-1 list-disc pl-5">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(result.draft).then(() => setCopied(true));
          }}
          className="min-h-11 rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
        >
          {copied ? "Copied" : "Copy draft"}
        </button>
        <a
          href={GOOGLE_PROFILE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:border-violet-400"
        >
          Open Google Business Profile
        </a>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-600">
        Then paste it into {where}. Read it first: you are responsible for what you post.
      </p>
    </div>
  );
}

function KitForm({
  kind,
  identity,
  button,
  where,
  children,
}: {
  kind: Kind;
  identity: { businessName: string; market: string };
  button: string;
  where: string;
  children: ReactNode;
}) {
  const [result, setResult] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!identity.businessName.trim() || !identity.market.trim()) {
      setError("Add your business name and your city at the top of the page first.");
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    const body = { ...Object.fromEntries(new FormData(event.currentTarget).entries()), ...identity, kind };
    try {
      const response = await fetch("/api/tools/gbp-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not write a draft.");
      setResult(data as Draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not write a draft.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {children}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? "Writing…" : button}
      </button>
      <ErrorNote error={error} />
      <DraftResult result={result} where={where} />
    </form>
  );
}

export function GbpKitPanel({ defaultBusinessName, defaultMarket }: { defaultBusinessName: string; defaultMarket: string }) {
  const [businessName, setBusinessName] = useState(defaultBusinessName);
  const [market, setMarket] = useState(defaultMarket);
  const identity = { businessName, market };

  return (
    <>
      <Card title="Your business">
        <p className="text-sm text-slate-600">Used in every draft below. Write them as they appear on your Google profile.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={labelText}>
            Business name
            <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} maxLength={120} className={field} autoComplete="organization" />
          </label>
          <label className={labelText}>
            City you serve
            <input value={market} onChange={(e) => setMarket(e.target.value)} maxLength={120} placeholder="Visalia, CA" className={field} />
          </label>
        </div>
      </Card>

      <Card title="1. This week's post">
        <p className="mb-4 text-sm text-slate-600">One post a week is plenty. Pick a topic and get a short draft, ending with your licence lines.</p>
        <KitForm kind="post" identity={identity} button="Write this week's post" where="a new post on your profile">
          <label className={labelText}>
            Topic
            <select name="topic" defaultValue="first_time_buyer" className={field}>
              {GBP_POST_TOPICS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className={labelText}>
            Anything you want it to say (optional)
            <textarea name="notes" rows={3} maxLength={600} className={field} placeholder="For example: we now offer Saturday appointments." />
          </label>
        </KitForm>
      </Card>

      <Card title="2. Reply to a review">
        <p className="mb-4 text-sm text-slate-600">
          Paste the review. The reply thanks the person without repeating anything about their loan. The review is sent to our AI
          provider to write this one draft, and YPN USA does not save it.
        </p>
        <KitForm kind="review_reply" identity={identity} button="Write a reply" where="the reply box under that review">
          <label className={labelText}>
            Star rating
            <select name="stars" defaultValue="5" className={field}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "star" : "stars"}
                </option>
              ))}
            </select>
          </label>
          <label className={labelText}>
            The review
            <textarea name="reviewText" rows={4} maxLength={2000} className={field} placeholder="Paste what the customer wrote." />
          </label>
        </KitForm>
      </Card>

      <Card title="3. Your profile description">
        <p className="mb-4 text-sm text-slate-600">A clear description, written to fit in 750 characters. Do this once, then refresh it when your services change.</p>
        <KitForm kind="description" identity={identity} button="Write my description" where="the description on your profile">
          <label className={labelText}>
            Loan types you offer (optional)
            <input name="services" maxLength={600} className={field} placeholder="Purchase, refinance, FHA, VA, conventional" />
          </label>
          <label className={labelText}>
            Anything else to include (optional)
            <textarea name="notes" rows={3} maxLength={600} className={field} placeholder="For example: Spanish spoken, evening appointments." />
          </label>
        </KitForm>
      </Card>
    </>
  );
}
