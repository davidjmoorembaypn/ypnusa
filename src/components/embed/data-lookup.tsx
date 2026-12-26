"use client";

import { useId, useState } from "react";
import { track } from "@/lib/track";

export interface LookupStat {
  label: string;
  value: string;
  note?: string;
}
export interface LookupOption {
  id: string;
  name: string;
  stats: LookupStat[];
}

/** The body of an embeddable data widget: pick a place, see its numbers. All data arrives as props. */
export function DataLookup({
  widget,
  heading,
  pickLabel,
  options,
  initialId,
  source,
  reportUrl,
  reportLabel,
}: {
  widget: string;
  heading: string;
  pickLabel: string;
  options: LookupOption[];
  initialId?: string;
  source: string;
  reportUrl: string;
  reportLabel: string;
}) {
  const selectId = useId();
  const [id, setId] = useState(options.some((o) => o.id === initialId) ? (initialId as string) : options[0].id);
  const current = options.find((o) => o.id === id) ?? options[0];
  return (
    <div className="mx-auto w-full max-w-xl p-4 text-slate-900">
      <h1 className="text-lg font-bold text-[#13254a]">{heading}</h1>
      <label htmlFor={selectId} className="mt-3 block text-sm font-semibold text-slate-800">
        {pickLabel}
      </label>
      <select
        id={selectId}
        value={id}
        onChange={(e) => {
          setId(e.target.value);
          track("data_widget_lookup", { widget });
        }}
        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <dl aria-live="polite" className="mt-4 grid grid-cols-2 gap-3">
        {current.stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-slate-700">{s.label}</dt>
            <dd className="mt-1 text-xl font-bold text-[#13254a]">{s.value}</dd>
            {s.note ? <dd className="mt-0.5 text-xs text-slate-600">{s.note}</dd> : null}
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs leading-5 text-slate-600">
        {source}{" "}
        <a href={reportUrl} target="_blank" rel="noopener nofollow" className="font-semibold text-violet-800 underline">
          {reportLabel}
        </a>
      </p>
    </div>
  );
}
