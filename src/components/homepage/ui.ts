/** Shared light-theme classes for the homepage, so every section's buttons and links match. */

/** Main action: white on emerald-700 (5.5:1). */
export const BTN_PRIMARY =
  "inline-flex min-h-[48px] items-center justify-center rounded-full bg-emerald-700 px-6 py-3 text-center text-sm font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:-translate-y-0.5 hover:bg-emerald-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0";

/** Highlighted alternative action: slate-900 on amber-400 (9:1). */
export const BTN_ACCENT =
  "inline-flex min-h-[48px] items-center justify-center rounded-full bg-amber-400 px-6 py-3 text-center text-sm font-bold text-slate-900 shadow-lg shadow-amber-900/20 transition hover:-translate-y-0.5 hover:bg-amber-300 motion-reduce:transition-none motion-reduce:hover:translate-y-0";

export const BTN_SECONDARY =
  "inline-flex min-h-[48px] items-center justify-center rounded-full border border-slate-400 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-900 transition hover:bg-slate-50";

export const LINK = "font-semibold text-violet-800 underline underline-offset-2 hover:text-violet-950";

export const EYEBROW = "text-xs font-semibold uppercase tracking-[0.22em] text-violet-800";

export const H2 = "text-balance text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]";
