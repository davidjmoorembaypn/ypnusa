"use client";

import { useEffect, useState } from "react";
import type { CerebroTurnMeta } from "./types";

type Phase = "waiting" | "sending" | "done" | "cancelled" | "failed";

/**
 * Shown when Cerebro proposes something that changes the account. Nothing has happened yet: the
 * loan officer reads exactly what would be done and approves or cancels. The signed token from the
 * server goes back unchanged; the server runs what it stored, not anything sent from here.
 */
export function HitlApprovalCard({ action }: { action: NonNullable<CerebroTurnMeta["hitl"]> }) {
  const [phase, setPhase] = useState<Phase>("waiting");
  const [message, setMessage] = useState("");
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const left = Math.max(0, Date.parse(action.expiresAt) - Date.now());
    const timer = window.setTimeout(() => setExpired(true), left);
    return () => window.clearTimeout(timer);
  }, [action.expiresAt]);

  async function decide(decision: "approve" | "reject") {
    setPhase("sending");
    try {
      const res = await fetch("/api/cerebro/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actionId: action.actionId, signature: action.signature, decision }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (res.ok && body?.ok) {
        setPhase(decision === "approve" ? "done" : "cancelled");
        setMessage(body.message ?? "");
      } else if (res.status === 429 || res.status >= 500) {
        // Nothing was decided: leave the buttons so the user can try again.
        setPhase("waiting");
        setMessage("That did not go through. Nothing was done. Please try again.");
      } else {
        setPhase("failed");
        setMessage(body?.error ?? "That could not be processed. Nothing was done.");
      }
    } catch {
      setPhase("waiting");
      setMessage("Couldn't reach the server. Nothing was done. Please try again.");
    }
  }

  const open = phase === "waiting" && !expired;

  return (
    <section aria-label="Approval needed" className="w-full max-w-md self-start overflow-hidden rounded-xl border border-amber-300 bg-white text-slate-900 shadow-sm">
      <header className="border-b border-amber-300 bg-amber-50 px-4 py-2.5">
        <p className="text-sm font-bold text-slate-900">Approval needed</p>
        <p className="text-xs text-slate-700">Nothing has happened yet.</p>
      </header>
      <div className="px-4 py-3">
        <p className="text-sm font-semibold text-slate-900">{action.summary}</p>
        <dl className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 text-sm">
          {action.params.map((param) => (
            <div key={param.label} className="flex items-start justify-between gap-4 px-3 py-2">
              <dt className="shrink-0 text-slate-600">{param.label}</dt>
              <dd className="break-words text-right font-semibold text-slate-900">{param.value}</dd>
            </div>
          ))}
        </dl>

        {open ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => decide("approve")}
              className="min-h-11 rounded-lg border border-amber-400 bg-amber-300 px-4 text-sm font-bold text-slate-900 hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Approve &amp; Execute
            </button>
            <button
              type="button"
              onClick={() => decide("reject")}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Cancel
            </button>
          </div>
        ) : null}

        <p role="status" aria-live="polite" className="mt-3 text-sm text-slate-700">
          {phase === "sending" ? "Working…" : null}
          {phase === "waiting" && expired ? "This request expired after five minutes. Ask Cerebro again." : null}
          {phase === "waiting" && !expired ? message : null}
          {phase === "done" || phase === "cancelled" || phase === "failed" ? message : null}
        </p>
      </div>
    </section>
  );
}
