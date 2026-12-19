"use client";

import { useState } from "react";
import { track } from "@/lib/track";

/** Read-only code box with a copy button. Falls back to manual selection if the clipboard is blocked. */
export function CopySnippet({
  code,
  label,
  tone = "dark",
  buttonLabel = "Copy code",
}: {
  code: string;
  label: string;
  /** "light" for white pages such as the dashboard. */
  tone?: "dark" | "light";
  buttonLabel?: string;
}) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
      track("embed_code_copied", { widget: label });
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied("idle"), 3000);
  }

  return (
    <div className="mt-3">
      <textarea
        readOnly
        aria-label={`${label} embed code`}
        value={code}
        rows={6}
        onFocus={(e) => e.currentTarget.select()}
        className={
          tone === "light"
            ? "w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-5 text-slate-800"
            : "w-full rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-xs leading-5 text-violet-100"
        }
      />
      <button
        type="button"
        onClick={copy}
        className={
          tone === "light"
            ? "mt-2 inline-flex min-h-[44px] items-center rounded-full bg-violet-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-violet-800"
            : "mt-2 inline-flex min-h-[44px] items-center rounded-full bg-white px-5 py-2 text-sm font-bold text-[#17152f] transition hover:bg-violet-100"
        }
      >
        {copied === "done" ? "Copied" : copied === "failed" ? "Select the code and copy it" : buttonLabel}
      </button>
    </div>
  );
}
