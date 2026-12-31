"use client";

import { useId, useState } from "react";

const INPUT = "min-h-12 w-full min-w-0 bg-transparent px-3 text-base text-slate-900 outline-none";

/**
 * A number the visitor types. Keeps what they typed on screen ("1,200", "6.") and reports the
 * number, so the field never fights them while they edit. An empty field counts as 0.
 */
export function NumberField({
  label,
  value,
  onChange,
  prefix,
  suffix,
  hint,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  hint?: string;
  max?: number;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
        {label}
      </label>
      <div className="mt-1.5 flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-violet-600 focus-within:ring-2 focus-within:ring-violet-200">
        {prefix ? <span aria-hidden className="pl-3 text-slate-600">{prefix}</span> : null}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={draft ?? value.toLocaleString("en-US", { maximumFractionDigits: 3 })}
          onChange={(event) => {
            const typed = event.target.value.replace(/[^\d.,]/g, "").slice(0, 15);
            const number = Number(typed.replaceAll(",", ""));
            setDraft(typed);
            onChange(Number.isFinite(number) ? Math.min(number, max ?? 1e9) : 0);
          }}
          onBlur={() => setDraft(null)}
          className={INPUT}
        />
        {suffix ? <span aria-hidden className="shrink-0 pr-3 text-sm text-slate-600">{suffix}</span> : null}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs leading-5 text-slate-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** One choice out of two or three, as buttons. */
export function ChoiceField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-slate-800">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-800 has-[:checked]:border-violet-700 has-[:checked]:bg-violet-700 has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 has-[:focus-visible]:ring-offset-2"
          >
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** One line of the result. */
export function ResultRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2 ${strong ? "font-semibold text-slate-900" : "text-slate-700"}`}>
      <dt className="text-sm">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
