import Link from "next/link";
import type { GettingStartedStep } from "@/lib/getting-started";

/** Dashboard home: the few setup steps left, with one button each. Hidden once all are done. */
export function GettingStartedCard({ steps }: { steps: GettingStartedStep[] }) {
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === steps.length) return null;
  const nextId = steps.find((step) => !step.done)?.id;

  return (
    <section aria-labelledby="getting-started-title" className="mt-6 rounded-3xl border border-violet-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="getting-started-title" className="text-lg font-semibold">
          Get set up
        </h2>
        <span className="rounded-full bg-violet-100 px-3 py-1 text-sm font-semibold text-violet-800">
          {doneCount} of {steps.length} done
        </span>
      </div>
      <ol className="mt-4 space-y-3">
        {steps.map((step, index) => (
          <li
            key={step.id}
            className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
              step.done ? "border-emerald-200 bg-emerald-50" : step.id === nextId ? "border-violet-300 bg-violet-50" : "border-slate-200"
            }`}
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                  step.done ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"
                }`}
              >
                {step.done ? "✓" : index + 1}
              </span>
              <div>
                <p className={`font-semibold ${step.done ? "text-emerald-900" : "text-slate-900"}`}>
                  {step.title}
                  {step.done ? <span className="sr-only"> (done)</span> : null}
                </p>
                {step.done ? null : <p className="mt-1 text-sm text-slate-600">{step.detail}</p>}
              </div>
            </div>
            {step.done ? null : (
              <Link
                href={step.href}
                className={`inline-flex shrink-0 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold ${
                  step.id === nextId
                    ? "bg-[#13254a] text-white hover:bg-[#1c3566]"
                    : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                }`}
              >
                {step.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
