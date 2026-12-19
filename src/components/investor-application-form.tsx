"use client";

import { useState, type FormEvent } from "react";
import { INVESTMENT_RANGES, INVESTOR_MESSAGE_MAX } from "@/content/investors";

const LABEL = "block text-sm font-semibold";
const INPUT = "mt-1 min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-base font-normal text-slate-900";

export function InvestorApplicationForm({ fallbackEmail }: { fallbackEmail: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/investors/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
      const answer = (await response.json().catch(() => null)) as { message?: string; error?: string | { message?: string } } | null;
      if (response.ok) setDone(answer?.message ?? "Application sent.");
      else setError((typeof answer?.error === "string" ? answer.error : answer?.error?.message) ?? `That didn't go through. Please email ${fallbackEmail}.`);
    } catch {
      setError(`We couldn't reach the server. Please try again or email ${fallbackEmail}.`);
    }
    setBusy(false);
  }

  if (done) return <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 font-semibold text-emerald-950">{done}</p>;

  return (
    <form onSubmit={submit} className="relative grid gap-5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <label className={LABEL}>Name<input name="name" required maxLength={120} autoComplete="name" className={INPUT} /></label>
      <label className={LABEL}>Email<input name="email" type="email" required maxLength={160} autoComplete="email" className={INPUT} /></label>
      <label className={LABEL}>Phone (optional)<input name="phone" type="tel" maxLength={40} autoComplete="tel" className={INPUT} /></label>
      <label className={LABEL}>
        Investment range (optional)
        <select name="range" defaultValue="" className={INPUT}>
          <option value="">Prefer not to say</option>
          {INVESTMENT_RANGES.map((range) => <option key={range}>{range}</option>)}
        </select>
      </label>
      <label className={`${LABEL} sm:col-span-2`}>Message<textarea name="message" required rows={5} maxLength={INVESTOR_MESSAGE_MAX} className={INPUT} /></label>
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>Leave this blank<input name="fax2" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className="inline-flex min-h-12 items-center rounded-full bg-slate-900 px-6 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? "Sending…" : "Send application"}
        </button>
        <p className="mt-3 text-xs leading-5 text-slate-600">We take no payment here. Please don&rsquo;t send bank, card or Social Security numbers.</p>
        {error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-800">{error}</p> : null}
      </div>
    </form>
  );
}
