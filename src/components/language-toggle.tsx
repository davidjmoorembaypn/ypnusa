"use client";

import { saveLang, type Lang } from "@/lib/lang";

/** Switches a borrower chat or form between English and Spanish. It always names the other language, in that language. */
export function LanguageToggle({ lang, onChange, disabled, className = "" }: { lang: Lang; onChange: (lang: Lang) => void; disabled?: boolean; className?: string }) {
  const other: Lang = lang === "es" ? "en" : "es";
  return (
    <button
      type="button"
      lang={other}
      disabled={disabled}
      onClick={() => {
        saveLang(other);
        onChange(other);
      }}
      className={`rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 transition hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:opacity-50 ${className}`}
    >
      {other === "es" ? "Español" : "English"}
    </button>
  );
}
