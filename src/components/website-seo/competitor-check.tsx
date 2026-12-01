"use client";

import { useState } from "react";
import { track } from "@/lib/track";
import type { CompetitorComparison } from "@/lib/website-seo/competitors";

/**
 * Local competitor check: the officer pastes up to 3 competitor websites (one tap opens the
 * Google search for their city to find them) and sees what those sites do better.
 */
export function CompetitorCheck(props: {
  searchUrl: string;
  place?: string;
  initialUrls?: string[];
  initialComparison?: CompetitorComparison | null;
  initialCheckedAt?: string;
  hasOwnCheck: boolean;
}) {
  const [urls, setUrls] = useState<string[]>(() => {
    const start = [...(props.initialUrls ?? [])];
    while (start.length < 3) start.push("");
    return start.slice(0, 3);
  });
  const [comparison, setComparison] = useState<CompetitorComparison | null>(props.initialComparison ?? null);
  const [checkedAt, setCheckedAt] = useState<string | undefined>(props.initialCheckedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function compare(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const list = urls.map((u) => u.trim()).filter(Boolean);
    if (list.length === 0) {
      setError("Paste at least one competitor's website address.");
      return;
    }
    setBusy(true);
    setError(null);
    track("website_seo_competitors_started", { count: list.length });
    try {
      const res = await fetch("/api/website-seo/competitors", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ urls: list }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; comparison?: CompetitorComparison; checkedAt?: string }
        | null;
      if (!res.ok || !data?.ok || !data.comparison) {
        setError(data?.error ?? "Something went wrong comparing those sites. Please try again.");
        return;
      }
      setComparison(data.comparison);
      setCheckedAt(data.checkedAt);
    } catch {
      setError("We couldn't reach YPN USA just now. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm sm:p-6">
      <h2 className="text-xl font-semibold">Compare with local competitors</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        See what the loan officers who show up first{props.place ? ` in ${props.place}` : ""} do better than your site.{" "}
        <a
          href={props.searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-violet-700 underline"
          onClick={() => track("website_seo_competitor_search_open")}
        >
          Open the Google search for your area
        </a>
        , then paste the websites of the top 3 loan officers (skip Zillow, Yelp and other directories).
      </p>
      {!props.hasOwnCheck ? (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Check your own website above first, then compare.</p>
      ) : (
        <form onSubmit={compare} className="mt-4 space-y-3">
          {urls.map((value, i) => (
            <input
              key={i}
              type="text"
              inputMode="url"
              spellCheck={false}
              aria-label={`Competitor website ${i + 1}`}
              placeholder={`Competitor ${i + 1}, for example theirname.com`}
              value={value}
              maxLength={300}
              onChange={(e) => setUrls((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
              className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
            />
          ))}
          <button
            type="submit"
            disabled={busy}
            className="rounded-2xl bg-violet-700 px-6 py-3 text-base font-semibold text-white transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-70"
          >
            {busy ? "Comparing… about 20 seconds" : comparison ? "Compare again" : "Compare"}
          </button>
          <p className="text-xs leading-5 text-slate-500">
            We read each competitor&rsquo;s public home page once, and skip any site that asks automated tools not to.
          </p>
          {error ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </p>
          ) : null}
        </form>
      )}

      {comparison ? (
        <div className="mt-6 space-y-4" aria-live="polite">
          {comparison.topGaps.length > 0 ? (
            <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-950">
              <p className="font-semibold">Where competitors are ahead of you</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {comparison.topGaps.map((gap) => (
                  <li key={gap.id}>
                    {gap.label}
                    {gap.count > 1 ? ` (${gap.count} competitors)` : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-2">Open each one in your fix list above and tap &ldquo;Fix it for me&rdquo;.</p>
            </div>
          ) : (
            <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
              Your site does at least as well as these competitors on every check. Keep it up.
            </p>
          )}
          <ul className="divide-y divide-slate-100">
            <li className="flex items-center justify-between py-3 text-sm">
              <span className="font-semibold">Your site</span>
              <span className="font-semibold">{comparison.ownScore} / 100</span>
            </li>
            {comparison.competitors.map((c) => (
              <li key={c.url} className="py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate" title={c.url}>
                    {c.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </span>
                  <span className="shrink-0 font-semibold">{c.score === null ? "Not checked" : `${c.score} / 100`}</span>
                </div>
                {c.error ? <p className="mt-1 text-slate-500">{c.error}</p> : null}
                {c.betterAt.length > 0 ? (
                  <p className="mt-1 text-slate-600">Better than you at: {c.betterAt.map((b) => b.label).join(", ")}.</p>
                ) : null}
              </li>
            ))}
          </ul>
          {checkedAt ? <p className="text-xs text-slate-500">Compared {new Date(checkedAt).toLocaleString()}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
