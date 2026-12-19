"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** A side panel over the list. Esc, the Close button or a click outside goes back to `closeHref`. */
export function DetailDrawer({ closeHref, label, children }: { closeHref: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={() => router.push(closeHref, { scroll: false })}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-xl overflow-y-auto bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
    >
      <div className="min-h-full p-5 sm:p-6">
        <div className="flex justify-end">
          <button type="button" onClick={() => ref.current?.close()} className="inline-flex min-h-11 items-center rounded-full border border-slate-400 px-4 text-sm font-semibold">
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Reloads the list every 30 seconds while the tab is in view and nobody is using the filters. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible" && !document.activeElement?.matches("input, select")) router.refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
