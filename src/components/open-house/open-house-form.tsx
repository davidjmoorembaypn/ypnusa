"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { OpenHouseRecord } from "@/lib/types";

const input = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";

type Name = "address" | "when" | "priceUsd" | "downPaymentPct" | "ratePct" | "aprPct" | "taxYearlyUsd" | "insuranceYearlyUsd" | "hoaMonthlyUsd" | "miMonthlyUsd" | "partnerName" | "partnerCompany" | "partnerLicense";

function Field({ name, label, home, hint, wide, numeric, optional }: { name: Name; label: string; home?: OpenHouseRecord; hint?: string; wide?: boolean; numeric?: boolean; optional?: boolean }) {
  const saved = home?.[name];
  return (
    <label className={`text-sm font-medium text-slate-800 ${wide ? "sm:col-span-2" : ""}`}>
      {label}{optional ? <span className="font-normal text-slate-500"> (optional)</span> : null}
      <input name={name} defaultValue={saved === undefined || (optional && saved === 0) ? "" : String(saved)} required={!optional} inputMode={numeric ? "decimal" : undefined} maxLength={80} autoComplete="off" className={input} />
      {hint ? <span className="mt-1 block font-normal text-slate-600">{hint}</span> : null}
    </label>
  );
}

/** One form for a new home or a saved one. Every loan figure is the officer's own: none is filled in. */
export function OpenHouseForm({ home, partnerEmail }: { home?: OpenHouseRecord; partnerEmail?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/open-house", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(new FormData(event.currentTarget)), ...(home ? { id: home.id } : {}) }) });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; id?: string; error?: string } | null;
      if (!response.ok || !data?.id) throw new Error(data?.error || "That didn't save. Please try again.");
      router.push(`/dashboard/open-house?flyer=${encodeURIComponent(data.id)}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That didn't save. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <Field name="address" label="Home address" home={home} wide />
      <Field name="when" label="Date and time" home={home} hint="Like Sunday, Jan 10, 1:00 to 4:00" optional wide />
      <Field name="priceUsd" label="List price ($)" home={home} numeric />
      <Field name="downPaymentPct" label="Down payment (%)" home={home} numeric />
      <Field name="ratePct" label="Interest rate (%)" home={home} hint="Your number for this example. We never fill it in." numeric />
      <Field name="aprPct" label="APR (%)" home={home} hint="From your loan software. Ads that show a rate must show it." numeric />
      <label className="text-sm font-medium text-slate-800">
        Loan length
        <select name="termYears" defaultValue={String(home?.termYears ?? 30)} className={input}>
          {[30, 25, 20, 15, 10].map((years) => <option key={years} value={years}>{years} years, fixed rate</option>)}
        </select>
      </label>
      <Field name="taxYearlyUsd" label="Property tax per year ($)" home={home} numeric />
      <Field name="insuranceYearlyUsd" label="Home insurance per year ($)" home={home} numeric />
      <Field name="hoaMonthlyUsd" label="HOA dues per month ($)" home={home} numeric optional />
      <Field name="miMonthlyUsd" label="Mortgage insurance per month ($)" home={home} hint="Usually needed when less than 20% is put down." numeric optional />
      <details className="rounded-xl border border-slate-200 p-4 sm:col-span-2" open={Boolean(home?.partnerName)}>
        <summary className="cursor-pointer text-sm font-semibold">Add the agent hosting it (optional)</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="partnerName" label="Agent's name" home={home} optional />
          <Field name="partnerCompany" label="Agent's brokerage" home={home} optional />
          <Field name="partnerLicense" label="Agent's license number" home={home} optional />
          <label className="text-sm font-medium text-slate-800">
            Agent&apos;s email<span className="font-normal text-slate-500"> (optional)</span>
            <input name="partnerEmail" type="email" defaultValue={partnerEmail} maxLength={120} autoComplete="off" className={input} />
          </label>
          <p className="text-sm leading-6 text-slate-600 sm:col-span-2">Add their email and we&apos;ll ask them once if they want to know who came by. After they say yes, each buyer who agrees is emailed to them too: name, phone and email only.</p>
        </div>
      </details>
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
          {busy ? "Saving…" : home ? "Save changes" : "Make my page and flyer"}
        </button>
        <p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>
      </div>
    </form>
  );
}

export function RemoveOpenHouse({ id }: { id: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const link = "inline-flex min-h-11 items-center text-sm font-semibold underline";
  async function remove() {
    const response = await fetch("/api/open-house", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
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
        <button type="button" className={`${link} text-slate-700`} onClick={() => setAsking(true)}>Remove</button>
      )}
      <span role="alert" className="text-sm text-rose-800">{error}</span>
    </span>
  );
}
