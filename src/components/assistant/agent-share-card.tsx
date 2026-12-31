"use client";

import { useState } from "react";

export interface AgentShare {
  agentName: string;
  wording: string;
}

/**
 * Asks a buyer whether the open house's agent may have their contact details too. Nothing is ticked
 * for them, "No thanks" is as easy as yes, and the exact words above the buttons go back to the
 * server with a yes. A no is remembered on this device, so it is asked once.
 */
export function AgentShareCard({ offer, sessionId, storageKey }: { offer: AgentShare | null; sessionId: () => string | null; storageKey: string }) {
  const [state, setState] = useState<"ask" | "busy" | "shared" | "declined" | "failed">("ask");
  // The offer goes away once it has been used, so the name is kept for the thank-you line.
  const [sharedWith, setSharedWith] = useState("");
  if (state === "shared") return <p role="status" className="mt-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">Done. {sharedWith} has your contact details for this home.</p>;
  if (state === "declined") return <p role="status" className="mt-3 text-sm text-slate-600">OK, nothing was shared with the agent.</p>;
  if (!offer) return null;

  let declinedBefore = false;
  try {
    declinedBefore = window.localStorage.getItem(storageKey) === "no";
  } catch {
    // Private browsing: they may be asked again after a reload.
  }
  if (declinedBefore) return null;

  async function share() {
    setState("busy");
    const response = await fetch("/api/open-house/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: sessionId(), wording: offer!.wording }),
    }).catch(() => null);
    if (response?.ok) setSharedWith(offer!.agentName);
    setState(response?.ok ? "shared" : "failed");
  }

  function decline() {
    try {
      window.localStorage.setItem(storageKey, "no");
    } catch {
      // Nothing to remember it with.
    }
    setState("declined");
  }

  const button = "min-h-11 rounded-full px-5 text-sm font-semibold disabled:opacity-50";
  return (
    <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm leading-6 text-slate-800">{offer.wording}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" disabled={state === "busy"} onClick={() => void share()} className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>Yes, share with {offer.agentName}</button>
        <button type="button" disabled={state === "busy"} onClick={decline} className={`${button} border border-slate-300 bg-white hover:bg-slate-100`}>No thanks</button>
      </div>
      {state === "failed" ? <p role="alert" className="mt-2 text-sm text-rose-800">That didn&apos;t go through, so nothing was shared. Please try again.</p> : null}
    </div>
  );
}
