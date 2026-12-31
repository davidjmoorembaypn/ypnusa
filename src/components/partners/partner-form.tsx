"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { InviteOutcome } from "@/lib/partner-agents";

const input = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";

const SAID: Record<InviteOutcome, string> = {
  sent: "Invited. Their page goes live when they say yes.",
  already_answered: "Saved. They already answered, so no email was sent.",
  recently_sent: "Saved. They already got an email in the last day, so we didn't send another.",
  limit: "Saved, but no email was sent: they were asked three times, or you reached today's limit of 10.",
  off: "Saved, but agent emails are switched off right now.",
  failed: "Saved, but the email didn't go out. Press the button again in a minute.",
};

/** Names one agent and one of the officer's ZIP codes. The agent's own yes puts the page live. */
export function PartnerForm({ zips }: { zips: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/partners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(form))) }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as { invite?: InviteOutcome; error?: string } | null;
    if (response?.ok && data?.invite) {
      setMessage({ ok: true, text: SAID[data.invite] });
      if (data.invite !== "failed") form.reset();
      router.refresh();
    } else setMessage({ ok: false, text: data?.error ?? "That didn't save. Please try again." });
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-medium text-slate-800">Agent&apos;s name<input name="name" required maxLength={60} autoComplete="off" className={input} /></label>
      <label className="text-sm font-medium text-slate-800">Agent&apos;s email<input name="email" type="email" required maxLength={120} autoComplete="off" className={input} /></label>
      <label className="text-sm font-medium text-slate-800">Brokerage<span className="font-normal text-slate-500"> (optional)</span><input name="company" maxLength={60} autoComplete="off" className={input} /></label>
      <label className="text-sm font-medium text-slate-800">License number<span className="font-normal text-slate-500"> (optional)</span><input name="license" maxLength={30} autoComplete="off" className={input} /></label>
      <label className="text-sm font-medium text-slate-800">
        ZIP code the page is about
        <select name="zip" className={input}>{zips.map((zip) => <option key={zip}>{zip}</option>)}</select>
      </label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
          {busy ? "Sending" : "Make the page and invite them"}
        </button>
        {message ? <p role={message.ok ? "status" : "alert"} className={`mt-2 text-sm ${message.ok ? "text-emerald-800" : "text-rose-800"}`}>{message.text}</p> : null}
      </div>
    </form>
  );
}

export function TakePageDown({ id }: { id: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const link = "inline-flex min-h-11 items-center text-sm font-semibold underline";
  async function remove() {
    const response = await fetch("/api/partners", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (response?.ok) router.refresh();
    else setError("That didn't work. Please try again.");
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-4">
      {asking ? (
        <>
          <button type="button" className={`${link} text-rose-800`} onClick={remove}>Yes, take the page down</button>
          <button type="button" className={`${link} text-slate-700`} onClick={() => setAsking(false)}>Keep it</button>
        </>
      ) : (
        <button type="button" className={`${link} text-slate-700`} onClick={() => setAsking(true)}>Take down</button>
      )}
      <span role="alert" className="text-sm text-rose-800">{error}</span>
    </span>
  );
}
