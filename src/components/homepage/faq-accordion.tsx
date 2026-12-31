"use client";

import { useId, useState } from "react";
import { track } from "@/lib/track";

/**
 * FAQ accordion: each question is a real button with aria-expanded and aria-controls pointing at
 * its answer region. Answers stay in the HTML when collapsed (hidden, not removed), so the visible
 * questions and the FAQPage structured data always match.
 */
export function FaqAccordion({ items }: { items: ReadonlyArray<{ q: string; a: string }> }) {
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));

  function toggle(index: number) {
    if (!open.has(index)) track("home_faq_open", { question: items[index].q.slice(0, 90), position: index + 1 });
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const expanded = open.has(index);
        const buttonId = `${baseId}-q-${index}`;
        const panelId = `${baseId}-a-${index}`;
        return (
          <div key={item.q} className="rounded-2xl border border-slate-200 bg-white">
            <h3>
              <button
                type="button"
                id={buttonId}
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => toggle(index)}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-base font-semibold text-slate-900"
              >
                <span>{item.q}</span>
                {/* An icon, not a "+" character, so the heading's text is just the question. */}
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  className={`h-5 w-5 shrink-0 text-violet-800 transition-transform ${expanded ? "rotate-45" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M10 4v12M4 10h12" />
                </svg>
              </button>
            </h3>
            <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!expanded} className="px-5 pb-5">
              <p className="text-sm leading-relaxed text-slate-800">{item.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
