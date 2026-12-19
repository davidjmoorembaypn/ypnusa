"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { AREA_CHOICES, SPONSOR_PLANS } from "@/content/advertise";

const INPUT = "mt-1 min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-base font-normal text-slate-900";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block self-end text-sm font-semibold">
      {label}
      {hint ? <span className="block text-xs font-normal text-slate-600">{hint}</span> : null}
      {children}
    </label>
  );
}

export function SponsorApplicationForm() {
  const id = useId();
  const [area, setArea] = useState("");
  const [state, setState] = useState<{ busy: boolean; done: string; error: string }>({ busy: false, done: "", error: "" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState({ busy: true, done: "", error: "" });
    try {
      const response = await fetch("/api/advertise/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(form), confirmed: form.get("confirmed") === "yes" }),
      });
      const answer = (await response.json().catch(() => null)) as { message?: string; error?: { message?: string } | string } | null;
      if (response.ok) {
        setState({ busy: false, done: answer?.message ?? "Application received.", error: "" });
        return;
      }
      const problem = typeof answer?.error === "string" ? answer.error : answer?.error?.message;
      setState({ busy: false, done: "", error: problem ?? "That didn't go through. Please try again." });
    } catch {
      setState({ busy: false, done: "", error: "We couldn't reach the server. Check your connection and try again." });
    }
  }

  if (state.done) {
    return <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 font-semibold text-emerald-950">{state.done}</p>;
  }

  return (
    <form onSubmit={submit} className="relative grid gap-5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <Row label="Law firm name"><input name="firmName" required maxLength={120} autoComplete="organization" className={INPUT} /></Row>
      <Row label="Responsible licensed attorney"><input name="attorneyName" required maxLength={120} autoComplete="name" className={INPUT} /></Row>
      <Row label="State bar number"><input name="barNumber" required maxLength={30} className={INPUT} /></Row>
      <Row label="State of that license" hint="Two letters"><input name="barState" required maxLength={2} pattern="[A-Za-z]{2}" placeholder="CA" className={INPUT} /></Row>
      <Row label="Office city or county" hint="A real, staffed office"><input name="officeCity" required maxLength={80} className={INPUT} /></Row>
      <Row label="Office state" hint="Two letters"><input name="officeState" required maxLength={2} pattern="[A-Za-z]{2}" placeholder="CA" className={INPUT} /></Row>
      <fieldset className="sm:col-span-2">
        <legend className="text-sm font-semibold">Placement</legend>
        <div className="mt-2 grid gap-2">
          {SPONSOR_PLANS.map((plan, index) => (
            <label key={plan.name} className="flex min-h-12 items-center gap-3 rounded-lg border border-slate-300 px-3 text-sm">
              <input type="radio" name="plan" value={plan.name} defaultChecked={index === 0} className="h-5 w-5" /> {plan.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <label htmlFor={`${id}-area`} className="block text-sm font-semibold">County or metro you want</label>
        <div className="mt-2 flex flex-wrap gap-2">
          {AREA_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={area === choice}
              onClick={() => setArea(choice)}
              className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${area === choice ? "border-violet-700 bg-violet-50 text-violet-900" : "border-slate-400"}`}
            >
              {choice}
            </button>
          ))}
        </div>
        <input id={`${id}-area`} name="area" required maxLength={100} value={area} onChange={(event) => setArea(event.target.value)} className={INPUT} />
      </div>
      <Row label="Firm website"><input name="website" type="url" required maxLength={300} placeholder="https://" autoComplete="url" className={INPUT} /></Row>
      <Row label="One-line description (optional)"><input name="blurb" maxLength={200} className={INPUT} /></Row>
      <Row label="Contact email"><input name="contactEmail" type="email" required maxLength={160} autoComplete="email" className={INPUT} /></Row>
      <Row label="Contact phone"><input name="contactPhone" type="tel" required maxLength={30} autoComplete="tel" className={INPUT} /></Row>
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Leave this blank
          <input name="fax2" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="flex items-start gap-3 text-sm leading-6 sm:col-span-2">
        <input type="checkbox" name="confirmed" value="yes" required className="mt-1 h-5 w-5 shrink-0" />
        <span>Our firm supplies and approves its own ad copy and is responsible for making sure it follows the advertising rules of every state bar that applies to us.</span>
      </label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={state.busy} className="inline-flex min-h-12 items-center rounded-full bg-slate-900 px-6 text-sm font-semibold text-white disabled:opacity-60">
          {state.busy ? "Sending…" : "Send application"}
        </button>
        <p className="mt-3 text-xs leading-5 text-slate-600">
          No payment is taken here. We use your contact details only to reply about this application. Your bar number, email and phone are never shown on the site.
        </p>
        {state.error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-800">{state.error}</p> : null}
      </div>
    </form>
  );
}
