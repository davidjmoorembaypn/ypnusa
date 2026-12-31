"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const FIELDS = [
  { id: "fullName", label: "Your full name", autoComplete: "name", inputMode: "text", optional: false },
  { id: "nmlsId", label: "Your NMLS ID", autoComplete: "off", inputMode: "numeric", optional: false },
  { id: "phone", label: "Business phone", autoComplete: "tel", inputMode: "tel", optional: false },
  { id: "company", label: "Company", autoComplete: "organization", inputMode: "text", optional: true },
] as const;

/**
 * The name, NMLS ID and phone every listing needs, asked right here instead of sending the officer
 * to the onboarding pages and back. Saves the same profile through the same checks.
 */
export function ListingProfileForm({ initial }: { initial: Partial<Record<(typeof FIELDS)[number]["id"], string>> }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const profile = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "profile", completedStep: 1, profile }),
      });
      const data = (await response.json().catch(() => null)) as { ok: boolean; error?: string; field?: string } | null;
      if (data?.ok) {
        router.refresh();
        return; // stays on "Saving…" until the page shows the next step
      }
      setError({ message: data?.error ?? "We couldn't save that. Please try again.", field: data?.field });
    } catch {
      setError({ message: "You seem to be offline. Please try again." });
    }
    setSaving(false);
  }

  return (
    <section aria-labelledby="listing-profile" className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 id="listing-profile" className="text-lg font-semibold">
        First, who are you?
      </h2>
      <p className="mt-1 text-sm text-slate-600">You type this once. Cerebro writes the rest from it.</p>
      <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2" noValidate>
        {FIELDS.map((field) => (
          <label key={field.id} className="text-sm font-medium">
            {field.label} {field.optional ? <span className="font-normal text-slate-500">(optional)</span> : null}
            <input
              name={field.id}
              defaultValue={initial[field.id] ?? ""}
              autoComplete={field.autoComplete}
              inputMode={field.inputMode}
              required={!field.optional}
              aria-invalid={error?.field === field.id || undefined}
              className={`mt-1 h-11 w-full rounded-xl border px-3 text-base ${error?.field === field.id ? "border-rose-500" : "border-slate-300"}`}
            />
          </label>
        ))}
        {error ? (
          <p role="alert" className="text-sm font-medium text-rose-700 sm:col-span-2">
            {error.message}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={saving}
          className="min-h-12 rounded-full bg-violet-700 px-6 text-base font-semibold text-white transition hover:bg-violet-800 disabled:opacity-60 sm:justify-self-start"
        >
          {saving ? "Saving…" : "Next"}
        </button>
      </form>
    </section>
  );
}
