"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, ErrorNote, GenerateButton } from "@/components/intelligence/dashboard-shell";
import { RunHistoryPanel } from "@/components/autopilot/run-history-panel";
import { track } from "@/lib/track";
import type { ReviewArea, ReviewChange, ReviewImpact, SiteReview } from "@/lib/website-seo/autopilot-review";

const LEAD_GOALS = [
  { value: "all", label: "All leads" },
  { value: "buyer", label: "Buyers" },
  { value: "refinance", label: "Refinance" },
  { value: "seller", label: "Sellers" },
];

const AREA_LABEL: Record<ReviewArea, string> = {
  title: "Page title in Google",
  description: "Description in Google",
  h1: "Main headline",
  intro: "Opening paragraph",
  cta: "Main button",
};

const IMPACT_STYLE: Record<ReviewImpact, string> = {
  high: "bg-rose-100 text-rose-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-slate-100 text-slate-700",
};

const IMPACT_LABEL: Record<ReviewImpact, string> = { high: "Biggest impact", medium: "Worth doing", low: "Nice to have" };

const inputClass = "w-full rounded-full border border-slate-300 px-4 py-2 text-sm focus:border-violet-500 focus:outline-none";

function hostOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

/** Website Autopilot: reviews a real page, then lets the officer pick rewrites with a live before-and-after preview. */
export function AutopilotPanel() {
  const [url, setUrl] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [leadGoal, setLeadGoal] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<SiteReview | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  // Open the last review, including one Cerebro ran in chat, so its preview is here without a new check.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/autopilot/plan")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; review?: SiteReview | null } | null) => {
        if (!cancelled && data?.ok && data.review) {
          setReview((current) => current ?? data.review!);
          setUrl((current) => current || data.review!.url);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function runReview() {
    if (!url.trim()) {
      setError("Enter your website address, for example yourname.com.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/autopilot/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, city: city || undefined, state: state || undefined, leadGoal }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; review?: SiteReview; error?: string } | null;
      if (!res.ok || !data?.ok || !data.review) {
        setError(data?.error ?? "We couldn't review that page. Please try again.");
        return;
      }
      setReview(data.review);
      setHistoryRefreshKey((n) => n + 1);
      track("autopilot_review_done", { changes: data.review.changes.length, source: data.review.source });
    } catch {
      setError("You seem to be offline. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <Card title="Review my website">
        <p className="text-sm text-slate-600">
          Cerebro reads your real page, tells you what already works, and rewrites only what holds it back. You see a
          preview of every change before you use it. Nothing on your website changes.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-6"
          onSubmit={(event) => {
            event.preventDefault();
            void runReview();
          }}
        >
          <label className="text-sm font-medium sm:col-span-6">
            Website address
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="yourname.com"
              inputMode="url"
              autoComplete="url"
              className={`${inputClass} mt-1`}
            />
          </label>
          <label className="text-sm font-medium sm:col-span-3">
            City you want to be found in <span className="font-normal text-slate-500">(optional)</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="text-sm font-medium sm:col-span-1">
            State
            <input
              value={state}
              onChange={(e) => setState(e.target.value.toUpperCase().slice(0, 2))}
              placeholder="CA"
              className={`${inputClass} mt-1`}
            />
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            More of
            <select value={leadGoal} onChange={(e) => setLeadGoal(e.target.value)} className={`${inputClass} mt-1`}>
              {LEAD_GOALS.map((goal) => (
                <option key={goal.value} value={goal.value}>
                  {goal.label}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-6">
            <GenerateButton onClick={() => void runReview()} loading={loading}>
              {loading ? "Reading your page and thinking it through…" : "Review my site"}
            </GenerateButton>
            {loading ? <p className="mt-2 text-xs text-slate-500">This takes about 30 to 60 seconds.</p> : null}
          </div>
        </form>
        <div className="mt-3">
          <ErrorNote error={error} />
        </div>
      </Card>

      {review ? <ReviewResult key={`${review.url}-${historyRefreshKey}`} review={review} /> : null}

      <RunHistoryPanel refreshKey={historyRefreshKey} />
    </div>
  );
}

interface Choice extends ReviewChange {
  chosen: boolean;
  versions: string[];
}

function ReviewResult({ review }: { review: SiteReview }) {
  const [choices, setChoices] = useState<Choice[]>(() => review.changes.map((change) => ({ ...change, chosen: true, versions: [change.after] })));
  const [view, setView] = useState<"after" | "before">("after");
  const [busyArea, setBusyArea] = useState<ReviewArea | null>(null);
  const [saveState, setSaveState] = useState<{ status: "idle" | "saving" | "saved" | "error"; message?: string }>({ status: "idle" });

  const after = { ...review.current };
  for (const choice of choices) if (choice.chosen) after[choice.area] = choice.after;
  const shown = view === "after" ? after : review.current;
  const chosenCount = choices.filter((choice) => choice.chosen).length;

  function update(area: ReviewArea, patch: Partial<Choice>) {
    setChoices((list) => list.map((choice) => (choice.area === area ? { ...choice, ...patch } : choice)));
    setSaveState({ status: "idle" });
  }

  async function anotherVersion(choice: Choice) {
    // Cycle through versions already fetched before asking for new ones.
    const index = choice.versions.indexOf(choice.after);
    if (index >= 0 && index < choice.versions.length - 1) {
      update(choice.area, { after: choice.versions[index + 1] });
      return;
    }
    setBusyArea(choice.area);
    try {
      const res = await fetch("/api/autopilot/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area: choice.area, url: review.url, avoid: choice.versions }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; versions?: string[]; error?: string } | null;
      if (!res.ok && data?.error) setSaveState({ status: "error", message: data.error });
      const fresh = (data?.versions ?? []).filter((line) => !choice.versions.includes(line));
      if (fresh.length) update(choice.area, { versions: [...choice.versions, ...fresh], after: fresh[0] });
      else if (choice.versions.length > 1) update(choice.area, { after: choice.versions[0] });
      track("autopilot_another_version", { area: choice.area });
    } finally {
      setBusyArea(null);
    }
  }

  async function saveChosen() {
    setSaveState({ status: "saving" });
    try {
      const res = await fetch("/api/autopilot/keep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          changes: choices.filter((choice) => choice.chosen).map(({ area, before, after: text, why }) => ({ area, before, after: text, why })),
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; saved?: number; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setSaveState({ status: "error", message: data?.error ?? "We couldn't save those. Please try again." });
        return;
      }
      setSaveState({
        status: "saved",
        message: `Saved ${data.saved} change${data.saved === 1 ? "" : "s"} to your website changes. Nothing is live until you approve and publish it.`,
      });
      track("autopilot_changes_saved", { count: data.saved ?? 0 });
    } catch {
      setSaveState({ status: "error", message: "You seem to be offline. Please try again." });
    }
  }

  return (
    <div className="space-y-6">
      <Card title={`Review of ${hostOf(review.url)}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">
            Score {review.score}/100 · {review.grade}
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            {review.changes.length
              ? `${review.changes.length} change${review.changes.length === 1 ? "" : "s"} worth making`
              : "No wording changes needed"}
          </span>
        </div>
        <p className="mt-4 text-base leading-7 text-slate-800">{review.summary}</p>
        {review.keep.length ? (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <h3 className="text-sm font-semibold text-emerald-900">Keep these, they already work</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-emerald-900">
              {review.keep.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      {choices.length ? (
        <Card title="Preview">
          <div className="inline-flex rounded-full border border-slate-300 p-1" role="tablist" aria-label="Preview">
            {(["before", "after"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={view === option}
                onClick={() => setView(option)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${view === option ? "bg-violet-700 text-white" : "text-slate-700"}`}
              >
                {option === "before" ? "Your page now" : `With ${chosenCount} change${chosenCount === 1 ? "" : "s"}`}
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">How Google shows it</p>
              <div className="mt-2 rounded-2xl border border-slate-200 bg-white p-4">
                <p className="truncate text-xs text-slate-600">{hostOf(review.url)}</p>
                <p className="mt-1 text-lg leading-6 text-[#1a0dab]">{shown.title || "(no page title)"}</p>
                <p className="mt-1 text-sm leading-5 text-slate-700">{shown.description || "(no description: Google picks text from the page)"}</p>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Top of your page</p>
              <div className="mt-2 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-violet-50 p-6">
                <p className="text-2xl font-semibold leading-tight text-slate-900">{shown.h1 || "(no main headline)"}</p>
                {shown.intro ? <p className="mt-3 text-sm leading-6 text-slate-700">{shown.intro}</p> : null}
                <span className="mt-4 inline-block rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white">
                  {shown.cta || "(no button found)"}
                </span>
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            A sketch of the words, not your site&rsquo;s design. Your colors, photos and layout stay the same.
          </p>
        </Card>
      ) : null}

      {choices.length ? (
        <Card title="Changes, most important first">
          <ol className="space-y-4">
            {choices.map((choice) => (
              <li
                key={choice.area}
                className={`rounded-2xl border p-4 ${choice.chosen ? "border-violet-200 bg-white" : "border-slate-200 bg-slate-50 opacity-75"}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{AREA_LABEL[choice.area]}</h3>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${IMPACT_STYLE[choice.impact]}`}>{IMPACT_LABEL[choice.impact]}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">What we found: {choice.problem}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Now</p>
                    <p className="mt-1 text-sm text-slate-500">{choice.before || "(nothing)"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Cerebro&rsquo;s rewrite</p>
                    <p className="mt-1 text-sm font-medium text-slate-900">{choice.after}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  <span className="font-semibold">Why: </span>
                  {choice.why}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <input type="checkbox" checked={choice.chosen} onChange={(e) => update(choice.area, { chosen: e.target.checked })} />
                    Use this
                  </label>
                  <button
                    type="button"
                    disabled={busyArea === choice.area}
                    onClick={() => void anotherVersion(choice)}
                    className="rounded-full border border-violet-300 px-3 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-60"
                  >
                    {busyArea === choice.area ? "Writing…" : "Another version"}
                  </button>
                  <CopyText value={choice.after} label={AREA_LABEL[choice.area]} />
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-600">Where to paste it</summary>
                  <p className="mt-1 text-xs text-slate-600">{choice.where}</p>
                </details>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!chosenCount || saveState.status === "saving" || saveState.status === "saved"}
              onClick={() => void saveChosen()}
              className="rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
            >
              {saveState.status === "saving"
                ? "Saving…"
                : saveState.status === "saved"
                  ? "Saved"
                  : `Save ${chosenCount} chosen change${chosenCount === 1 ? "" : "s"}`}
            </button>
            {saveState.message ? (
              <p role="status" className={`text-sm ${saveState.status === "error" ? "text-rose-700" : "text-slate-700"}`}>
                {saveState.message}
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {review.otherFixes.length ? (
        <Card title="Other fixes">
          <ul className="space-y-3">
            {review.otherFixes.map((fix) => (
              <li key={fix.checkId} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{fix.label}</h3>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${IMPACT_STYLE[fix.impact]}`}>{IMPACT_LABEL[fix.impact]}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{fix.found}</p>
                <p className="mt-1 text-sm text-slate-800">{fix.fix}</p>
              </li>
            ))}
          </ul>
          <Link href="/dashboard/website-seo" className="mt-4 inline-block text-sm font-semibold text-violet-800">
            Get ready-made code for these on Website SEO →
          </Link>
        </Card>
      ) : null}
    </div>
  );
}

function CopyText({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard blocked: the text is still selectable */
        }
      }}
      className="rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
