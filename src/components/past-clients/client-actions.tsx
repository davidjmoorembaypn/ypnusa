"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const secondary = "inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60";

async function send(method: "PATCH" | "DELETE", body?: unknown): Promise<string> {
  try {
    const response = await fetch("/api/past-clients", { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (response.ok) return "";
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    return data?.error || "That didn't save. Please try again.";
  } catch {
    return "That didn't save. Check your connection and try again.";
  }
}

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(method: "PATCH" | "DELETE", body?: unknown) {
    setBusy(true);
    const problem = await send(method, body);
    setError(problem);
    setBusy(false);
    if (!problem) router.refresh();
  }
  return { busy, error, run };
}

/** Opens the officer's own email or text app with the draft in it. The officer presses send there. */
export function MessageButtons({ id, emailHref, textHref, copy }: { id: string; emailHref?: string; textHref?: string; copy: string }) {
  const [note, setNote] = useState("");
  // This page can stay open for hours, so the hours and any opt-out are checked again on the press.
  async function openText(href: string) {
    setNote("Checking…");
    try {
      const response = await fetch(`/api/past-clients?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = (await response.json()) as { allowed?: boolean; note?: string; error?: string };
      setNote(data.allowed ? "" : data.note || data.error || "We couldn't check that right now. Please try again.");
      if (data.allowed) window.location.href = href;
    } catch {
      setNote("We couldn't check that right now. Please try again.");
    }
  }
  async function copyText() {
    try {
      await navigator.clipboard.writeText(copy);
      setNote("Copied");
    } catch {
      // Also where the browser has no clipboard at all.
      setNote("Select the message above to copy it");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      {emailHref ? <a href={emailHref} className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">Open in my email</a> : null}
      {textHref ? <button type="button" className={secondary} onClick={() => openText(textHref)}>Open as a text</button> : null}
      <button type="button" className={secondary} onClick={copyText}>Copy</button>
      <span aria-live="polite" className="text-sm text-slate-600">{note}</span>
    </div>
  );
}

/** Without `canMark` (a plan without this tool) only "Asked not to be contacted" is there. That one never depends on a plan. */
export function MarkButtons({ id, contacted, canMark = true }: { id: string; contacted: boolean; canMark?: boolean }) {
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {canMark ? (
          <button type="button" disabled={busy} className={secondary} onClick={() => run("PATCH", { id, mark: contacted ? "not_contacted" : "contacted" })}>
            {contacted ? "Put back on the list" : "I reached out"}
          </button>
        ) : null}
        {asking ? (
          <>
            <button type="button" disabled={busy} className={secondary} onClick={() => run("PATCH", { id, mark: "do_not_contact" })}>Yes, never contact</button>
            <button type="button" disabled={busy} className={secondary} onClick={() => setAsking(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" disabled={busy} className={secondary} onClick={() => setAsking(true)}>Asked not to be contacted</button>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-rose-800">{error}</p>
    </div>
  );
}

export function RemoveList() {
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  return (
    <div>
      {asking ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-slate-800">Remove everyone? This can&rsquo;t be undone.</p>
          <button type="button" disabled={busy} className="inline-flex min-h-11 items-center rounded-full bg-rose-700 px-5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60" onClick={() => run("DELETE")}>Remove my list</button>
          <button type="button" disabled={busy} className={secondary} onClick={() => setAsking(false)}>Keep it</button>
        </div>
      ) : (
        <button type="button" className={secondary} onClick={() => setAsking(true)}>Remove my list</button>
      )}
      <p aria-live="polite" className="text-sm text-rose-800">{error}</p>
    </div>
  );
}
