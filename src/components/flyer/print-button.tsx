"use client";

/** Opens the browser's print dialog; the flyer page hides everything but the flyer when printing. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white transition hover:bg-violet-800"
    >
      {label}
    </button>
  );
}
