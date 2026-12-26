"use client";

import { useState } from "react";
import { shareTargets } from "@/lib/share-links";
import { track } from "@/lib/track";

const ITEM =
  "inline-flex min-h-[44px] items-center rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-[#13254a] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500";

/**
 * Plain share links plus "Copy link". No third-party scripts, so nothing loads or tracks until
 * someone presses one. Light pages only.
 */
export function ShareLinks({ url, title, label = "Share this page", className = "" }: { url: string; title: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState("done");
      track("share", { method: "copy_link", item_id: url });
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2500);
  }
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="mr-1 text-sm font-semibold text-slate-700">{label}</span>
      {shareTargets(url, title).map(({ name, href }) => (
        <a
          key={name}
          href={href}
          {...(name === "Email" ? {} : { target: "_blank", rel: "noopener noreferrer nofollow" })}
          onClick={() => track("share", { method: name.toLowerCase(), item_id: url })}
          className={ITEM}
        >
          {name}
        </a>
      ))}
      <button type="button" onClick={() => void copy()} className={ITEM}>
        <span aria-live="polite">{state === "done" ? "Link copied" : state === "failed" ? "Copy the address bar" : "Copy link"}</span>
      </button>
    </div>
  );
}
