"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ZipInput } from "@/components/zip-input";
import { postJson } from "@/lib/client-api";
import { trackSeatWaitlistJoined } from "@/lib/conversion-events";
import { CLAIM_PAGE_SOURCE, WAITLIST_SOURCE, type SeatResult } from "@/lib/zip-seat";
import { isCompleteZip } from "@/lib/zip-session";

type FieldName = "name" | "email" | "zip" | "consent";

const INPUT =
  "mt-1 min-h-[48px] w-full rounded-xl border border-slate-500 bg-white px-4 py-2 text-base text-slate-900 aria-[invalid]:border-rose-700";

function Problem({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="mt-1 text-sm font-semibold text-rose-700">
      {text}
    </p>
  ) : null;
}

/**
 * Waitlist sign-up for a claimed or unopened ZIP code. Saved through the site's existing contact
 * storage (POST /api/demo-request), the same place /claim-territory saves its waitlist.
 */
export function WaitlistForm({ seat }: { seat: SeatResult }) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({ name: "", email: "", zip: seat.zip, phone: "" });
  const [consent, setConsent] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<FieldName, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  // The form opens because the visitor pressed "Join the Waitlist", so the cursor goes to it.
  useEffect(() => nameRef.current?.focus(), []);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const found: Partial<Record<FieldName, string>> = {};
    if (!form.name.trim()) found.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = "Enter a valid work email.";
    if (!isCompleteZip(form.zip)) found.zip = "Enter a valid 5-digit ZIP code.";
    if (!consent) found.consent = "Check the box so we may contact you about this ZIP code.";
    setProblems(found);
    setFailure(null);
    const first = (["name", "email", "zip", "consent"] as const).find((field) => found[field]);
    if (first) {
      formRef.current?.querySelector<HTMLInputElement>(`[data-field="${first}"] input`)?.focus();
      return;
    }
    setSending(true);
    try {
      const { data } = await postJson<{ ok?: boolean; error?: string; message?: string }>(
        "/api/demo-request",
        {
          name: form.name,
          workEmail: form.email.trim(),
          phone: form.phone,
          zip: form.zip,
          role: "Loan officer",
          source: WAITLIST_SOURCE,
          consent,
        },
        { signal: AbortSignal.timeout(15_000) },
      );
      if (!data?.ok) {
        setFailure(data?.error ?? "That did not go through. Please try again.");
        return;
      }
      trackSeatWaitlistJoined(CLAIM_PAGE_SOURCE, form.zip === seat.zip ? seat.status : "not_checked");
      setDone(data.message ?? "Your request is saved.");
    } catch {
      setFailure("We could not reach the site. Please try again in a moment.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="mt-4 rounded-2xl border border-emerald-400 bg-emerald-50 px-4 py-4">
        <p className="text-base font-semibold text-slate-900">Request received for ZIP code {form.zip}</p>
        <p className="mt-1 text-sm text-slate-800">{done}</p>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="mt-4 grid gap-3 border-t border-slate-200 pt-4">
      <h2 id={`${id}-title`} className="text-lg font-semibold text-slate-900">
        Join the Waitlist
      </h2>
      <div data-field="name">
        <label htmlFor={`${id}-name`} className="text-sm font-semibold text-slate-900">
          Name
        </label>
        <input
          ref={nameRef}
          id={`${id}-name`}
          type="text"
          autoComplete="name"
          maxLength={120}
          required
          aria-invalid={problems.name ? true : undefined}
          aria-describedby={problems.name ? `${id}-name-problem` : undefined}
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
          className={INPUT}
        />
        <Problem id={`${id}-name-problem`} text={problems.name} />
      </div>
      <div data-field="email">
        <label htmlFor={`${id}-email`} className="text-sm font-semibold text-slate-900">
          Work email
        </label>
        <input
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={160}
          required
          aria-invalid={problems.email ? true : undefined}
          aria-describedby={problems.email ? `${id}-email-problem` : undefined}
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
          className={INPUT}
        />
        <Problem id={`${id}-email-problem`} text={problems.email} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div data-field="zip">
          <label htmlFor={`${id}-zip`} className="text-sm font-semibold text-slate-900">
            ZIP code
          </label>
          <ZipInput
            id={`${id}-zip`}
            value={form.zip}
            onValueChange={(zip) => setForm((current) => ({ ...current, zip }))}
            required
            invalid={Boolean(problems.zip)}
            describedBy={problems.zip ? `${id}-zip-problem` : undefined}
            className={INPUT}
          />
          <Problem id={`${id}-zip-problem`} text={problems.zip} />
        </div>
        <div>
          <label htmlFor={`${id}-phone`} className="text-sm font-semibold text-slate-900">
            Phone (optional)
          </label>
          <input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={40}
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            className={INPUT}
          />
        </div>
      </div>
      <div data-field="consent">
        <label className="flex items-start gap-3 text-sm leading-6 text-slate-800">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            required
            aria-invalid={problems.consent ? true : undefined}
            aria-describedby={problems.consent ? `${id}-consent-problem` : undefined}
            className="mt-0.5 h-6 w-6 shrink-0 accent-emerald-700"
          />
          {/* The same wording as the site's other ZIP code form (territory-claim.tsx). */}
          <span>
            YPN USA may contact me by email and, if provided, phone about this request. We do not send text messages from this form.
          </span>
        </label>
        <Problem id={`${id}-consent-problem`} text={problems.consent} />
      </div>
      <p role="alert" className={failure ? "text-sm font-semibold text-rose-700" : "sr-only"}>
        {failure}
      </p>
      <button
        type="submit"
        disabled={sending}
        className="min-h-[52px] rounded-2xl bg-emerald-700 px-5 py-3 text-base font-bold text-white transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
      >
        {sending ? "Sending…" : "Join the Waitlist"}
      </button>
    </form>
  );
}
