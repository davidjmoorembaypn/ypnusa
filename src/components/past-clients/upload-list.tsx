"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

interface Outcome {
  ok: boolean;
  error?: string;
  added: number;
  updated: number;
  skippedCount: number;
  skipped: Array<{ row: number; reason: string }>;
  blankedCount: number;
  blanked: Array<{ row: number; column: string }>;
  ignoredColumns: string[];
  overLimit: number;
}

const people = (count: number) => `${count} ${count === 1 ? "client" : "clients"}`;

/** One button: pick the file, and it is read straight away. */
export function UploadList({ hasList }: { hasList: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError("");
    setOutcome(null);
    try {
      if (/\.(xlsx?|numbers)$/i.test(file.name)) throw new Error("That's a spreadsheet file. In Excel or Numbers, save it as CSV first, then pick that file.");
      const response = await fetch("/api/past-clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv: await file.text() }) });
      const data = (await response.json().catch(() => null)) as Outcome | null;
      if (!response.ok || !data?.ok) throw new Error(data?.error || "That didn't work. Please try again.");
      setOutcome(data);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That didn't work. Please try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-full px-5 text-sm font-semibold focus-within:ring-2 focus-within:ring-violet-300 focus-within:ring-offset-2 ${hasList ? "border border-violet-700 text-violet-800 hover:bg-violet-50" : "bg-violet-700 text-white hover:bg-violet-800"}`}>
          {busy ? "Reading your file…" : hasList ? "Upload a newer file" : "Choose your file"}
          <input ref={input} type="file" accept=".csv,text/csv" disabled={busy} className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
        </label>
        <a href="/samples/past-clients-sample.csv" download className="text-sm font-semibold text-violet-700 underline">Get a sample file</a>
      </div>
      <div aria-live="polite">
        {error ? <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{error}</p> : null}
        {outcome ? (
          <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">
            <p className="font-semibold">Added {people(outcome.added)}{outcome.updated ? `, updated ${outcome.updated}` : ""}.</p>
            {outcome.ignoredColumns.length ? <p className="mt-1">Not read or saved: {outcome.ignoredColumns.join(", ")}.</p> : null}
            {outcome.skippedCount ? <p className="mt-1">Skipped {outcome.skippedCount}: {outcome.skipped.slice(0, 5).map((item) => `row ${item.row} (${item.reason})`).join(", ")}{outcome.skippedCount > 5 ? " and more" : ""}.</p> : null}
            {outcome.blankedCount ? <p className="mt-1">Left blank because we couldn&rsquo;t read it: {outcome.blanked.slice(0, 5).map((item) => `${item.column} in row ${item.row}`).join(", ")}{outcome.blankedCount > 5 ? " and more" : ""}.</p> : null}
            {outcome.overLimit ? <p className="mt-1">{people(outcome.overLimit)} not added: your list is full.</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
