"use client";

import { useState } from "react";
import type { CerebroTurnMeta } from "./types";

/** Thumbs up or down on one answer (saved to its audit entry), and for the Free plan, how many of today's messages are left. */
export function FeedbackAndQuotaBar({ auditId, quota }: Pick<CerebroTurnMeta, "auditId" | "quota">) {
  const [choice, setChoice] = useState<"up" | "down" | null>(null);
  const [failed, setFailed] = useState(false);

  async function rate(feedback: "up" | "down") {
    const next = choice === feedback ? null : feedback;
    const previous = choice;
    setChoice(next);
    setFailed(false);
    try {
      const res = await fetch("/api/cerebro/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auditId, feedback: next }),
      });
      if (!res.ok) throw new Error("not saved");
    } catch {
      setChoice(previous);
      setFailed(true);
    }
  }

  const showQuota = quota?.tier === "free";
  if (!auditId && !showQuota) return null;

  const button = (value: "up" | "down", label: string, glyph: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={choice === value}
      onClick={() => rate(value)}
      className={`flex h-11 w-11 items-center justify-center rounded-lg border text-base ${
        choice === value ? "border-slate-900 bg-slate-200 text-slate-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      } focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900`}
    >
      <span aria-hidden="true">{glyph}</span>
    </button>
  );

  return (
    <div className="flex w-full max-w-md flex-wrap items-center justify-between gap-2 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-900">
      <p className="text-xs font-semibold text-slate-700">
        {showQuota && quota ? `${quota.remainingToday} of ${quota.dailyCap} free daily queries left` : "Was this answer useful?"}
      </p>
      {auditId ? (
        <div className="flex items-center gap-1.5">
          {button("up", "This answer was useful", "👍")}
          {button("down", "This answer was not useful", "👎")}
        </div>
      ) : null}
      {failed ? (
        <p role="status" className="w-full text-xs text-slate-700">
          Your rating was not saved. Please try again.
        </p>
      ) : null}
    </div>
  );
}
