"use client";

import { useState } from "react";
import { track } from "@/lib/track";

/**
 * Copies a piece of template text that is already visible on the page. If the clipboard is
 * blocked, it says so, and the reader can still select the text by hand.
 */
export function CopyTemplateButton({
  text,
  label,
  block,
  variant = "secondary",
}: {
  text: string;
  /** Button text, e.g. "Copy headline". */
  label: string;
  /** Which block was copied, for analytics. */
  block: string;
  variant?: "primary" | "secondary";
}) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
      track("template_copied", { template: "first_time_buyer_landing_page", block });
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2500);
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      data-copy-block={block}
      className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
        variant === "primary"
          ? "bg-violet-700 text-white hover:bg-violet-800"
          : "border border-violet-300 bg-white text-violet-800 hover:bg-violet-50"
      }`}
    >
      <span aria-live="polite">
        {state === "done" ? "Copied" : state === "failed" ? "Select the text and copy it" : label}
      </span>
    </button>
  );
}
