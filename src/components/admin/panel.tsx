import type { ReactNode } from "react";

/** Shared look of the owner control pages. Server-rendered; every form works without JavaScript. */
export const CARD = "rounded-xl border border-slate-200 bg-white p-5";
export const FIELD = "mt-1 min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-base text-slate-900";
export const BUTTON = "inline-flex min-h-11 items-center rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white";
export const BUTTON_LIGHT = "inline-flex min-h-11 items-center rounded-full border border-slate-400 px-4 py-2 text-sm font-semibold text-slate-900";

export function AdminPanel({ title, intro, msg, children }: { title: string; intro: string; msg?: string; children: ReactNode }) {
  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">{intro}</p>
        </header>
        {msg ? (
          <p role="status" className="rounded-lg border border-cyan-300 bg-cyan-50 p-3 text-sm font-medium">
            {msg.slice(0, 400)}
          </p>
        ) : null}
        {children}
      </div>
    </main>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      {hint ? <span className="block text-xs font-normal text-slate-600">{hint}</span> : null}
      {children}
    </label>
  );
}

export function when(iso: string | null | undefined): string {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" }) : "unknown";
}
