"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { trackZipCodeChecked } from "@/lib/conversion-events";
import { track } from "@/lib/track";
import { trackFunnel } from "@/lib/funnel-events";
import { freeSignupHref } from "@/lib/checkout";
import { ZIP_EXCLUSIVITY_NOTE } from "@/lib/claim-copy";
import { ZipInput } from "@/components/zip-input";
import { isCompleteZip } from "@/lib/zip-session";
import { ZipLoanDemandCard, ZipSearchTrafficCard, toLoanDemandView, toSearchTrafficView } from "@/components/zip-loan-demand";
import { ZipMarketSnapshot, toZipMarketView } from "@/components/zip-market-snapshot";

/** 60-day estimate from /api/territory/check (Census-based, see src/lib/zip-demand.ts). */
interface Demand {
  window_days?: number;
  total?: number;
  buyers?: number;
  sellers?: number;
  movers_in?: number;
  basis?: "census_acs" | "none";
  methodology?: string;
}

interface CheckResponse {
  ok?: boolean;
  zip?: string;
  valid?: boolean;
  available?: boolean;
  message?: string;
  city?: string | null;
  state?: string | null;
  demand?: Demand | null;
  market?: unknown;
  loanDemand?: unknown;
  searchTraffic?: unknown;
  error?: string;
}

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "result"; data: CheckResponse };

export function ZipDemandCheck() {
  const inputId = useId();
  const [zip, setZip] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    track("check_zip_page_view");
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const clean = zip.trim();
    if (!/^\d{5}$/.test(clean)) {
      setState({ kind: "error", message: "Enter a valid 5-digit ZIP code." });
      return;
    }
    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/territory/check?zip=${encodeURIComponent(clean)}`, {
        cache: "no-store",
        // Without a limit a dropped mobile connection leaves the button on "Checking…" for good.
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await res.json()) as CheckResponse;
      if (!res.ok || data.error) {
        setState({ kind: "error", message: data.error ?? "We could not check that ZIP code. Please try again." });
        return;
      }
      track("check_zip_result", { available: Boolean(data.available) });
      if (data.valid === true) {
        trackZipCodeChecked("zip_demand", Boolean(data.available));
        trackFunnel("zip_check_completed", { source: "zip_demand", path: window.location.pathname, available: data.available });
      }
      setState({ kind: "result", data });
    } catch {
      setState({ kind: "error", message: "We could not check that ZIP code. Please try again." });
    }
  }

  return (
    <div data-cerebro-avoid className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm md:p-8">
      <form onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="text-sm font-semibold uppercase tracking-[0.2em] text-violet-800">
          Your ZIP code (where you work)
        </label>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <ZipInput
            id={inputId}
            value={zip}
            onValueChange={(next) => {
              setZip(next);
              if (state.kind === "error") setState({ kind: "idle" });
            }}
            invalid={state.kind === "error"}
            placeholder="e.g. 93701"
            className="min-h-[52px] w-full rounded-2xl border border-slate-400 bg-white px-4 py-3 text-base font-semibold tracking-wide text-slate-900 outline-none ring-violet-700 placeholder:font-normal placeholder:text-slate-500 focus:ring-2"
          />
          <button
            type="submit"
            disabled={state.kind === "loading"}
            data-ready={isCompleteZip(zip) ? "true" : "false"}
            className={`min-h-[52px] shrink-0 rounded-2xl px-6 py-3 text-base border-2 border-emerald-700 font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 disabled:opacity-60 ${
              isCompleteZip(zip) ? "bg-emerald-700 text-white hover:bg-emerald-800" : "bg-white text-emerald-800 hover:bg-emerald-50"
            }`}
          >
            {state.kind === "loading" ? "Checking…" : "Check ZIP code availability"}
          </button>
        </div>
        <p className="mt-2 text-[13px] text-slate-700">
          {isCompleteZip(zip)
            ? "✓ 5 digits. Ready to check."
            : zip.length > 0
              ? `Enter ${5 - zip.length} more digit${5 - zip.length === 1 ? "" : "s"}.`
              : "Numbers only, 5 digits."}
        </p>
      </form>

      <div aria-live="polite" role="status" className="mt-5 min-h-[120px]">
        {state.kind === "idle" && (
          <p className="text-sm text-slate-700">
            Enter a ZIP code to see an estimate of how many households buy, sell or move there in a typical 60 days.
          </p>
        )}
        {state.kind === "loading" && (
          <div>
            <p className="text-sm text-slate-700">Checking this ZIP code…</p>
            <div aria-hidden className="mt-3 animate-pulse space-y-3">
              <div className="h-4 w-2/5 rounded-full bg-slate-300" />
              <div className="h-16 w-full rounded-xl bg-slate-200" />
            </div>
          </div>
        )}
        {state.kind === "error" && <p className="text-sm font-medium text-rose-700">{state.message}</p>}
        {state.kind === "result" && <Result data={state.data} />}
      </div>
    </div>
  );
}

function Result({ data }: { data: CheckResponse }) {
  if (data.valid === false) return <p className="text-sm font-medium text-rose-700">{data.message}</p>;
  const place = data.city && data.state ? `${data.city}, ${data.state}` : `ZIP code ${data.zip}`;
  const d = data.demand;
  return (
    <div>
      <p className="text-lg font-semibold text-slate-900">{place}</p>
      {d && d.basis === "census_acs" && typeof d.total === "number" ? (
        <>
          <p className="mt-1 text-slate-700">
            About <strong className="text-slate-900">{d.total}</strong> households buying, selling or moving in over a typical {d.window_days ?? 60} days.
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
            {[
              ["Buyers", d.buyers],
              ["Sellers", d.sellers],
              ["Renters in", d.movers_in],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-3">
                <dt className="text-xs uppercase tracking-wide text-slate-600">{label}</dt>
                <dd className="mt-1 text-xl font-semibold text-slate-900">{typeof value === "number" ? value : "n/a"}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            {d.methodology ?? "Illustrative market estimate, not a lead count."} Based on households that moved in during the past year (U.S. Census
            Bureau American Community Survey), not a forecast.
          </p>
        </>
      ) : (
        <p className="mt-1 text-slate-700">The Census has no residential data for this ZIP code, so there is no activity estimate.</p>
      )}
      <ZipMarketSnapshot market={toZipMarketView(data.market)} className="mt-4" />
      <ZipLoanDemandCard demand={toLoanDemandView(data.loanDemand)} className="mt-4" />
      {data.zip ? <ZipSearchTrafficCard zip={data.zip} traffic={toSearchTrafficView(data.searchTraffic)} className="mt-4" /> : null}
      <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900">
        {data.available ? (
          <>
            <strong>Available.</strong> No YPN USA loan officer holds this ZIP code right now.
          </>
        ) : (
          <>
            <strong>Claimed.</strong> Another YPN USA loan officer holds this ZIP code.
          </>
        )}
      </p>
      {data.available && data.zip ? (
        <>
          {/* The same three choices the home page offers for an available ZIP code. */}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <Link
              href={`/pricing?zip=${data.zip}#paid-plans`}
              onClick={() => track("zip_result_click", { cta: "compare_plans", source: "zip_demand" })}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-emerald-700 px-5 py-3 text-center text-sm font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 sm:col-span-2"
            >
              Compare Plans
            </Link>
            <a
              href={freeSignupHref("zip", data.zip)}
              onClick={() => track("sign_up_click", { plan: "free", source: "zip_demand" })}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-slate-400 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
            >
              Explore Free ($0)
            </a>
            <Link
              href="/demo"
              onClick={() => track("zip_result_click", { cta: "see_cerebro", source: "zip_demand" })}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full px-5 py-3 text-center text-sm font-semibold text-violet-800 underline underline-offset-2 hover:text-violet-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
            >
              See How Cerebro Works
            </Link>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-700">{ZIP_EXCLUSIVITY_NOTE}</p>
        </>
      ) : null}
      {data.available ? null : (
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/pricing"
            className="inline-flex min-h-[48px] items-center rounded-full border border-slate-400 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
          >
            Compare Plans
          </Link>
        </div>
      )}
    </div>
  );
}
