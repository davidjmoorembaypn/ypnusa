"use client";

import Link from "next/link";
import { CEREBRO_ASK_EVENT } from "@/components/assistant/assistant-chat";
import { track } from "@/lib/track";
import { VISIBILITY_PHASES } from "@/lib/visibility-phases";
import type { VisibilityScore, VisibilityStep } from "@/lib/visibility-score";

/**
 * The Google local checklist: the Local Visibility Score as a guided path. One progress bar,
 * the single next step called out on top, then each stage numbered in the order to do it.
 * Finished stages fold away so the officer only sees what's left.
 */
export function VisibilityScoreCard({ score, chatAnchorId }: { score: VisibilityScore; chatAnchorId: string }) {
  function askCerebro(stepId: string, prompt: string) {
    track("visibility_step_cerebro", { step: stepId });
    document.getElementById(chatAnchorId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.dispatchEvent(new CustomEvent(CEREBRO_ASK_EVENT, { detail: { prompt } }));
  }

  const phases = VISIBILITY_PHASES.map((phase) => {
    const steps = score.steps.filter((step) => step.phase === phase.id);
    const scored = steps.filter((step) => !step.comingSoon);
    return { ...phase, steps, done: scored.filter((step) => step.done).length, total: scored.length };
  }).filter((phase) => phase.steps.length > 0);
  const open = phases.flatMap((phase) => phase.steps).filter((step) => !step.done && !step.comingSoon);
  // Prefer a step the officer can act on now; "receive your first lead" only happens to them.
  const nextStep = open.find((step) => step.cerebroPrompt || step.href) ?? open[0];
  const currentPhaseId = nextStep?.phase;

  function action(step: VisibilityStep, prominent = false) {
    if (step.done) return null;
    if (step.comingSoon) {
      return (
        <span className="self-start rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500 sm:self-auto">
          Coming soon
        </span>
      );
    }
    const size = prominent ? "px-5 py-2.5 text-sm" : "px-4 py-2 text-xs";
    const solid = `self-start shrink-0 rounded-full bg-violet-700 font-semibold text-white transition hover:bg-violet-800 sm:self-auto ${size}`;
    if (step.cerebroPrompt) {
      return (
        <button type="button" onClick={() => askCerebro(step.id, step.cerebroPrompt!)} className={solid}>
          Do it with Cerebro
        </button>
      );
    }
    if (step.href) {
      return (
        <Link
          href={step.href}
          className={
            prominent
              ? solid
              : `self-start shrink-0 rounded-full border border-violet-300 font-semibold text-violet-800 transition hover:bg-violet-50 sm:self-auto ${size}`
          }
        >
          {step.hrefLabel ?? "Open"}
        </Link>
      );
    }
    return null;
  }

  return (
    <section aria-labelledby="visibility-score-title" className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="visibility-score-title" className="text-lg font-semibold">
            Your Google local checklist
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {score.doneCount} of {score.totalCount} steps done to be fully visible on Google in your area.
          </p>
        </div>
        <p className="text-4xl font-bold tracking-tight text-violet-700">{score.percent}%</p>
      </div>
      <div
        className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score.percent}
        aria-label="Google local checklist progress"
      >
        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500" style={{ width: `${score.percent}%` }} />
      </div>

      {nextStep ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">Your next step</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{nextStep.label}</p>
            {nextStep.cerebroPrompt || nextStep.href ? null : (
              <p className="mt-1 text-xs text-slate-600">Nothing to do here: this one happens once borrowers find you.</p>
            )}
          </div>
          {action(nextStep, true)}
        </div>
      ) : (
        <p className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
          Every step is done. Keep posting weekly and asking each closed client for a review.
        </p>
      )}

      <ol className="mt-5 space-y-3">
        {phases.map((phase, index) => {
          const complete = phase.total > 0 && phase.done === phase.total;
          return (
            <li key={phase.id}>
              <details open={phase.id === currentPhaseId} className="group rounded-2xl border border-slate-200">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                  <span className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        complete ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {complete ? "✓" : index + 1}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-900">
                        <span className="sr-only">Stage {index + 1}: </span>
                        {phase.title}
                      </span>
                      <span className="block text-xs text-slate-500">{phase.why}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-slate-500">
                    {phase.done} of {phase.total}
                    <span aria-hidden className="ml-2 inline-block transition group-open:rotate-90">
                      ›
                    </span>
                  </span>
                </summary>
                <ul className="divide-y divide-slate-100 border-t border-slate-100 px-4">
                  {phase.steps.map((step) => (
                    <li key={step.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="flex items-start gap-3 text-sm">
                        <span
                          aria-hidden
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            step.done ? "bg-emerald-500 text-white" : "border border-slate-300 text-transparent"
                          }`}
                        >
                          ✓
                        </span>
                        <span
                          className={step.done ? "text-slate-500 line-through" : step.comingSoon ? "text-slate-400" : "text-slate-800"}
                        >
                          {step.label}
                          <span className="sr-only">{step.done ? " (done)" : step.comingSoon ? " (coming soon)" : " (to do)"}</span>
                        </span>
                      </span>
                      {action(step)}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
