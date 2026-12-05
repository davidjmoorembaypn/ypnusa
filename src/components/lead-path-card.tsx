"use client";

import Link from "next/link";
import { CEREBRO_ASK_EVENT } from "@/components/assistant/assistant-chat";
import { track } from "@/lib/track";
import type { LeadPath, LeadPathStep } from "@/lib/lead-path";

/**
 * Dashboard home, first thing a loan officer sees: the fastest path to mortgage leads. One big
 * next step with one button, the rest of the path listed underneath in order, and finished steps
 * folded into a single line. Cerebro steps open the chat below with the ask already sent.
 */
export function LeadPathCard({ path, chatAnchorId }: { path: LeadPath; chatAnchorId: string }) {
  const total = path.steps.length;
  const percent = Math.round((path.doneCount / total) * 100);
  const next = path.next;
  const nextIndex = next ? path.steps.indexOf(next) : -1;
  const later = path.steps.filter((step, index) => !step.done && index !== nextIndex);
  const done = path.steps.filter((step) => step.done);

  function askCerebro(step: LeadPathStep, prompt: string) {
    track("lead_path_cerebro", { step: step.id });
    document.getElementById(chatAnchorId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.dispatchEvent(new CustomEvent(CEREBRO_ASK_EVENT, { detail: { prompt } }));
  }

  function button(step: LeadPathStep, prominent: boolean) {
    const className = prominent
      ? "inline-flex shrink-0 items-center justify-center rounded-full bg-[#13254a] px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-[#1c3566]"
      : "inline-flex shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50";
    if (step.action.kind === "cerebro") {
      const prompt = step.action.prompt;
      return (
        <button type="button" onClick={() => askCerebro(step, prompt)} className={className}>
          {step.action.label}
        </button>
      );
    }
    return (
      <Link href={step.action.href} onClick={() => track("lead_path_open", { step: step.id })} className={className}>
        {step.action.label}
      </Link>
    );
  }

  if (!next) {
    return (
      <section
        aria-labelledby="lead-path-title"
        className="mt-6 flex flex-col gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div>
          <h2 id="lead-path-title" className="text-lg font-semibold text-emerald-950">
            You&rsquo;re all set up for leads
          </h2>
          <p className="mt-1 text-sm text-emerald-900">
            Every step is done. Each week, post on Google and ask every closed client for a review. Cerebro writes both.
          </p>
        </div>
        <Link
          href="/dashboard/borrowers"
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          See my borrowers
        </Link>
      </section>
    );
  }

  return (
    <section aria-labelledby="lead-path-title" className="mt-6 rounded-3xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lead-path-title" className="text-lg font-semibold">
          Your fastest path to mortgage leads
        </h2>
        <span className="rounded-full bg-violet-100 px-3 py-1 text-sm font-semibold text-violet-800">
          {path.doneCount} of {total} done
        </span>
      </div>
      <div
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label="Path to leads progress"
      >
        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500" style={{ width: `${percent}%` }} />
      </div>

      <div className="mt-5 rounded-2xl border-2 border-violet-300 bg-violet-50 p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
          Do this next · Step {nextIndex + 1} of {total}
        </p>
        <p className="mt-2 text-xl font-semibold text-slate-900">{next.title}</p>
        <p className="mt-1 text-sm text-slate-700">{next.why}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {button(next, true)}
          <span className="text-xs text-slate-500">About {next.minutes} {next.minutes === 1 ? "minute" : "minutes"}</span>
        </div>
      </div>

      {later.length > 0 ? (
        <>
          <h3 className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">After that</h3>
          <ol className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {later.map((step) => (
              <li key={step.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-start gap-3 text-sm">
                  <span
                    aria-hidden
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700"
                  >
                    {path.steps.indexOf(step) + 1}
                  </span>
                  <span className="font-medium text-slate-800">{step.title}</span>
                </span>
                {button(step, false)}
              </li>
            ))}
          </ol>
        </>
      ) : null}

      {done.length > 0 ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-emerald-800">
            ✓ {done.length} {done.length === 1 ? "step" : "steps"} done
          </summary>
          <ul className="mt-2 space-y-1 pl-5 text-slate-500">
            {done.map((step) => (
              <li key={step.id} className="line-through">
                {step.title}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
