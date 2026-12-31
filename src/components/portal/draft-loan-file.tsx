"use client";

import { useState, type FormEvent } from "react";
import { LOAN_SYSTEMS } from "@/lib/handoff/draft-loan";

const FIELDS = [
  { name: "firstName", label: "First name", required: true },
  { name: "lastName", label: "Last name", required: true },
  { name: "street", label: "Property street address" },
  { name: "city", label: "City" },
  { name: "homeValueUsd", label: "Home price or value", numeric: true },
  { name: "loanAmountUsd", label: "Loan amount", numeric: true },
] as const;

/** Splits a two-part name; anything longer is left for the officer, who knows which part is the last name. */
function splitName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/);
  return parts.length === 2 ? { firstName: parts[0], lastName: parts[1] } : { firstName: name.trim() === "Borrower" ? "" : name.trim(), lastName: "" };
}

/**
 * Makes a MISMO 3.4 file that starts the borrower's loan application in the officer's own system:
 * the borrower's answers plus what the officer types here. Nothing typed here is saved.
 */
export function DraftLoanFile({ leadId, borrowerName }: { leadId: string; borrowerName: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const start = splitName(borrowerName);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const body = JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)));
    try {
      const response = await fetch(`/api/leads/${encodeURIComponent(leadId)}/export`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setMessage({ ok: false, text: data?.error ?? "Couldn't make that file. Try again." });
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `ypn-lead-${leadId.replace(/[^a-z0-9_-]/gi, "")}-mismo34.xml`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage({ ok: true, text: "Downloaded. Import it into your loan system, then finish the application there." });
    } catch {
      setMessage({ ok: false, text: "Couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="rounded-xl border border-violet-200 bg-white">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-semibold text-violet-800">Start the loan application in my loan system</summary>
      <form onSubmit={submit} className="flex flex-col gap-4 border-t border-violet-100 p-4">
        <p className="text-slate-700">
          The file already has what the borrower told Cerebro. Add what you know, download it and import it. Blank boxes are fine, except the name.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.map((field) => (
            <label key={field.name} className="flex flex-col gap-1">
              <span className="font-semibold text-slate-900">{field.label}</span>
              <input
                name={field.name}
                required={"required" in field}
                inputMode={"numeric" in field ? "decimal" : undefined}
                autoComplete="off"
                maxLength={100}
                defaultValue={field.name === "firstName" || field.name === "lastName" ? start[field.name] : ""}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900"
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-violet-700 px-5 font-semibold text-white hover:bg-violet-800 disabled:opacity-50">
            {busy ? "Making the file" : "Download loan file"}
          </button>
          {message ? (
            <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-emerald-700" : "text-rose-700"}>
              {message.text}
            </p>
          ) : null}
        </div>
        <div>
          <p className="font-semibold text-slate-900">How to import it</p>
          <dl className="mt-1 space-y-2 text-slate-700">
            {LOAN_SYSTEMS.map((system) => (
              <div key={system.name}>
                <dt className="font-semibold">{system.name}</dt>
                <dd>{system.steps}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-slate-600">Using something else? Look for &ldquo;import MISMO 3.4&rdquo; in its help. The file has no Social Security number, income or birth date.</p>
        </div>
      </form>
    </details>
  );
}
