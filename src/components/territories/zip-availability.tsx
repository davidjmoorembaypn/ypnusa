"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export interface ZipRow {
  zip: string;
  area: string;
  value: string;
  owner: string;
  claimHref: string;
  pricingHref: string;
}

type Status = "checking" | "open" | "held" | "unknown";

/**
 * The city's ZIP codes with their live status. Whether a ZIP code is open is asked of the ledger
 * when the page loads (GET /api/territory/check), never written into the page, so a held ZIP code
 * is never shown as open. Without JavaScript, or if the check fails, every row still links to the
 * live check on /claim-territory.
 */
export function ZipAvailability({ rows, city }: { rows: readonly ZipRow[]; city: string }) {
  const [status, setStatus] = useState<Record<string, Status>>({});

  useEffect(() => {
    let cancelled = false;
    // All the checks go out at once and the cards update together, so the list never fills in one card at a time.
    Promise.all(
      rows.map((row) =>
        fetch(`/api/territory/check?zip=${row.zip}`, { headers: { accept: "application/json" } })
          .then((response) => (response.ok ? response.json() : null))
          .then((body: { ok?: boolean; valid?: boolean; available?: boolean } | null): [string, Status] => [
            row.zip,
            body?.ok && body.valid ? (body.available ? "open" : "held") : "unknown",
          ])
          .catch((): [string, Status] => [row.zip, "unknown"]),
      ),
    ).then((results) => {
      if (!cancelled) setStatus(Object.fromEntries(results));
    });
    return () => {
      cancelled = true;
    };
  }, [rows]);

  const checking = rows.some((row) => !status[row.zip]);

  return (
    <div aria-busy={checking}>
      {checking ? (
        <p role="status" className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#0f172a] motion-reduce:animate-none" />
          Checking {rows.length} {city} ZIP codes live. This takes a few seconds.
        </p>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row) => {
          const state = status[row.zip] ?? "checking";
          return (
            <li key={row.zip} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-2xl font-bold text-[#0f172a]">{row.zip}</p>
                <p
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    state === "open"
                      ? "bg-emerald-100 text-emerald-900"
                      : state === "held"
                        ? "bg-slate-200 text-slate-800"
                        : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {state === "checking" ? (
                    <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-amber-600 motion-reduce:animate-none" />
                  ) : null}
                  {state === "open" ? "Open right now" : state === "held" ? "Held" : state === "checking" ? "Checking…" : "Check live"}
                </p>
              </div>
              <p className="mt-1 text-sm text-slate-700">{row.area}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-slate-600">Median home value</dt>
                  <dd className="font-semibold text-[#0f172a]">{row.value}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">Owner-occupied</dt>
                  <dd className="font-semibold text-[#0f172a]">{row.owner}</dd>
                </div>
              </dl>
              <div className="mt-5 flex flex-1 flex-col justify-end gap-2">
                <Link
                  href={row.claimHref}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0f172a] px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                >
                  {state === "open" ? `Lock in ZIP code ${row.zip}` : state === "held" ? `See open ZIP codes near ${row.zip}` : `Check ZIP code ${row.zip}`}
                </Link>
                <Link href={row.pricingHref} className="text-center text-sm font-semibold text-[#0f172a] underline underline-offset-2">
                  See plans for {row.zip}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-slate-700">
        Status is checked live when this page loads. Checking a {city} ZIP code is free and does not reserve it. A ZIP code locks at the first
        payment on a paid plan, and a free account does not hold one. Exclusivity applies within YPN USA.
      </p>
    </div>
  );
}
