import type { CerebroTurnMeta } from "./types";

const OUTCOME_LABEL = { executed: "Ran", hitl_pending: "Waiting for your approval", blocked: "Blocked" } as const;

/** Source pills under a Cerebro answer, with a drawer listing each tool it used, how long it took and what it found. */
export function CitationTrajectoryDrawer({ citations = [], trace = [] }: Pick<CerebroTurnMeta, "citations" | "trace">) {
  if (citations.length === 0 && trace.length === 0) return null;
  const labels = [...new Set(citations.map((citation) => citation.label))];

  return (
    <div className="w-full max-w-md self-start text-slate-900">
      {labels.length > 0 ? (
        <ul aria-label="Sources" className="flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <li key={label} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {label}
            </li>
          ))}
        </ul>
      ) : null}
      <details className="mt-1.5 rounded-lg border border-slate-200 bg-white">
        <summary className="cursor-pointer px-3 py-2 text-xs font-bold text-slate-900">Sources &amp; Execution Trace</summary>
        <div className="border-t border-slate-200 px-3 py-2">
          {trace.length > 0 ? (
            <ol className="space-y-1 text-xs text-slate-700">
              {trace.map((step, index) => (
                <li key={`${step.tool}-${index}`} className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-mono text-slate-900">{step.tool}</span>
                  <span>
                    {OUTCOME_LABEL[step.outcome]}
                    {step.reason ? ` (${step.reason.replace(/_/g, " ")})` : ""} · {Math.max(0, Math.round(step.ms))} ms
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-slate-700">No tools were used for this answer.</p>
          )}
          {citations.length > 0 ? (
            <ul className="mt-2 space-y-2 border-t border-slate-200 pt-2">
              {citations.map((citation, index) => (
                <li key={`${citation.source}-${index}`} className="text-xs">
                  <p className="font-semibold text-slate-900">{citation.source}</p>
                  <p className="text-slate-700">{citation.snippet}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </details>
    </div>
  );
}
