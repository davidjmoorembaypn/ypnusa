"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LETTER_DAYS, LETTER_PROGRAMS } from "@/lib/prequal-letter-text";

const input = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";
const primary = "min-h-11 rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60";

type Terms = { amount: number; program: string; validDays: number; city: string };

/** The officer sets the terms, edits the drafted letter, ticks that they reviewed it, and issues it. */
export function LetterForm({ leadId, program, maxLength }: { leadId: string; program: string; maxLength: number }) {
  const router = useRouter();
  const [terms, setTerms] = useState<Terms | null>(null);
  const [text, setText] = useState("");
  const [draftedAt, setDraftedAt] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call(body: Record<string, unknown>): Promise<{ text?: string; id?: string; draftedAt?: string } | null> {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/prequal-letters", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId, ...body }) });
      const data = (await response.json().catch(() => null)) as { text?: string; id?: string; draftedAt?: string; error?: string } | null;
      if (response.ok && data) return data;
      setError(data?.error || "That didn't save. Please try again.");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
    return null;
  }

  async function draft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next: Terms = {
      amount: Number(String(form.get("amount")).replace(/[$,\s]/g, "")),
      program: String(form.get("program")),
      validDays: Number(form.get("validDays")),
      city: String(form.get("city") ?? ""),
    };
    const data = await call({ step: "draft", terms: next });
    if (!data?.text) return;
    setTerms(next);
    setText(data.text);
    setDraftedAt(data.draftedAt ?? "");
    setReviewed(false);
    setBusy(false);
  }

  async function issue() {
    const data = await call({ step: "issue", terms, text, reviewed, draftedAt });
    if (!data?.id) return;
    router.push(`/dashboard/prequal-letters?letter=${encodeURIComponent(data.id)}`);
    router.refresh();
  }

  return (
    <div className="grid gap-5">
      <form onSubmit={draft} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-800">
          Highest purchase price ($)
          <input name="amount" required inputMode="numeric" autoComplete="off" maxLength={14} className={input} />
          <span className="mt-1 block font-normal text-slate-600">Your number, after your own review. We never fill it in.</span>
        </label>
        <label className="text-sm font-medium text-slate-800">
          Loan program
          <select name="program" defaultValue={program} className={input}>
            {LETTER_PROGRAMS.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-800">
          Good for
          <select name="validDays" defaultValue="90" className={input}>
            {LETTER_DAYS.map((days) => <option key={days} value={days}>{days} days</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-800">
          City or area<span className="font-normal text-slate-500"> (optional)</span>
          <input name="city" autoComplete="off" maxLength={60} className={input} />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className={primary}>{terms ? "Draft it again" : "Draft the letter"}</button>
          {terms ? <span className="ml-3 text-sm text-slate-600">This replaces the wording below.</span> : null}
        </div>
      </form>

      {terms ? (
        <div className="border-t border-slate-200 pt-5">
          <label className="block text-sm font-medium text-slate-800">
            Your letter (you can edit it)
            <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={maxLength} rows={24} disabled={busy} className={`${input} py-3 text-sm leading-relaxed`} />
          </label>
          <label className="mt-4 flex items-start gap-3 text-sm text-slate-800">
            <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} disabled={busy} className="mt-0.5 h-5 w-5 shrink-0 accent-violet-700" />
            <span>I reviewed this borrower&apos;s information myself, and the amount, program and wording are my decision.</span>
          </label>
          <button type="button" onClick={issue} disabled={busy || !reviewed || !text.trim()} className={`mt-4 ${primary}`}>Issue this letter</button>
          <p className="mt-2 text-sm text-slate-600">Nothing is sent to the borrower. You print or save it, then share it yourself.</p>
        </div>
      ) : null}

      {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{error}</p> : null}
    </div>
  );
}
