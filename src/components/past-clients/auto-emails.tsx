"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** The switch for automatic check-in emails. Turning it on needs the tick; turning it off is one press. */
export function AutoEmailSwitch({ on, statement }: { on: boolean; statement: string }) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(next: boolean) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/past-clients/auto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: next, agreed }) });
      if (response.ok) {
        setAgreed(false);
        router.refresh();
      } else {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error || "That didn't save. Please try again.");
      }
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4">
      {on ? (
        <button type="button" disabled={busy} onClick={() => save(false)} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
          Turn off
        </button>
      ) : (
        <div className="grid justify-items-start gap-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-800">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-violet-700" />
            {statement}
          </label>
          <button type="button" disabled={busy || !agreed} onClick={() => save(true)} className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
            Turn on
          </button>
        </div>
      )}
      <p aria-live="polite" className="mt-2 text-sm text-rose-800">{error}</p>
    </div>
  );
}
