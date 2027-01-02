"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ZipLoanDemandCard, ZipSearchTrafficCard, toLoanDemandView, toSearchTrafficView, type ZipLoanDemandView, type ZipSearchTrafficView } from "@/components/zip-loan-demand";
import { ZipMarketSnapshot, toZipMarketView, type ZipMarketView } from "@/components/zip-market-snapshot";
import { trackZipCodeChecked } from "@/lib/conversion-events";
import { track } from "@/lib/track";
import { trackFunnel } from "@/lib/funnel-events";
import { ZIP_EXCLUSIVITY_NOTE, claimedCountLine, zipStatusBadge } from "@/lib/claim-copy";
import { postJson } from "@/lib/client-api";
import { freeSignupHref } from "@/lib/checkout";
import { usePersonalization } from "@/lib/hooks/usePersonalization";
import { useCTAEngine } from "@/lib/hooks/useCTAEngine";
import { ctaForZip, nudgesWithoutDemand } from "@/lib/cta/ctaEngine";
import { ZipHint, ZipInput } from "@/components/zip-input";
import {
  ZIP_STORAGE_KEY,
  isCompleteZip,
  publishZipStatus,
  sanitizeZip,
  syncZipToPageUrl,
} from "@/lib/zip-session";

// PricingCta and older imports read these from here; the store itself lives in lib/zip-session.
export { ZIP_CHECKED_EVENT, ZIP_STORAGE_KEY } from "@/lib/zip-session";

type CheckState =
  | { status: "idle" }
  | { status: "checking" }
  | {
      status: "result";
      zip: string;
      available: boolean;
      totalClaimed: number;
      message: string;
      city?: string | null;
      state?: string | null;
      signupUrl?: string | null;
      demandTotal?: number | null;
      market?: ZipMarketView | null;
      loanDemand?: ZipLoanDemandView | null;
      searchTraffic?: ZipSearchTrafficView | null;
      source?: string | null;
    }
  | { status: "error"; message: string };

/** A nearby ZIP code the ledger confirmed as open (GET /api/territory/neighbors). */
interface OpenNeighbor {
  zip: string;
  city: string;
  state: string;
  miles: number;
}

type SubmitState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "done"; message: string; id?: string; demoUrl?: string }
  | { status: "error"; message: string };

/** Optional step 2 after the short form (progressive profiling). */
type DetailsState = "idle" | "saving" | "saved" | "skipped" | "failed";

const VOLUME_OPTIONS = [
  "Just me (solo LO)",
  "2–5 loan officers",
  "6–20 loan officers",
  "Whole brokerage / branch",
];



/** Loan programs with their own Cerebro question flow (matches the homepage's programs list). */
const LOAN_FLOWS = ["FHA", "VA", "Conventional", "DSCR", "HELOC"] as const;

export function TerritoryClaim({ source = "territory_section" }: { source?: string }) {
  const zipInputId = useId();
  const zipHintId = `${zipInputId}-hint`;
  const zipInputRef = useRef<HTMLInputElement>(null);
  const [zip, setZip] = useState("");
  const autoChecked = useRef(false);
  const [check, setCheck] = useState<CheckState>({ status: "idle" });
  const [submit, setSubmit] = useState<SubmitState>({ status: "idle" });
  const [consent, setConsent] = useState(false);
  // Open ZIP codes near a locked one, keyed by the ZIP code they were looked up for.
  const [neighbors, setNeighbors] = useState<{ forZip: string; list: OpenNeighbor[] } | null>(null);
  const neighborRequest = useRef<AbortController | null>(null);
  const personalization = usePersonalization();
  const cta = useCTAEngine();

  // Short form: three fields and consent. Company and team size are asked after the
  // first submit, as an optional one-tap step, so nobody faces a long form up front.
  const [form, setForm] = useState({
    name: "",
    workEmail: "",
    phone: "",
  });
  const [details, setDetails] = useState({ company: "", monthlyLeadVolume: "" });
  const [detailsState, setDetailsState] = useState<DetailsState>("idle");

  // A ZIP handed over in the URL (e.g. /claim-territory?zip=93720 from the ZIP demand
  // check) is prefilled and checked right away, so the visitor never types it twice.
  useEffect(() => {
    if (autoChecked.current) return;
    autoChecked.current = true;
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("zip");
      const remembered = sessionStorage.getItem(ZIP_STORAGE_KEY);
      // A ZIP handed over in the URL is checked right away (the visitor asked for it). One only
      // remembered from earlier is just prefilled: checking it unprompted would grow the card
      // after load and push the page down (layout shift), and the visitor is one tap away.
      if (fromUrl && /^\d{5}$/.test(fromUrl)) void runCheck(fromUrl);
      // Deferred a tick so the prefill isn't a synchronous state update inside the effect.
      else if (remembered && /^\d{5}$/.test(remembered)) void Promise.resolve().then(() => setZip(remembered));
    } catch {
      /** noop — prefill is a convenience only. */
    }
    // runCheck is stable enough for a one-time mount effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => neighborRequest.current?.abort(), []);

  function tryAnotherZip() {
    clearNeighbors();
    cta.reset();
    syncZipToPageUrl(null);
    publishZipStatus(null);
    setCheck({ status: "idle" });
    setSubmit({ status: "idle" });
    setDetailsState("idle");
    setZip("");
    zipInputRef.current?.focus();
  }

  async function runCheck(override?: string) {
    if (check.status === "checking") return;
    clearNeighbors();
    const clean = sanitizeZip(override ?? zip);
    // A new lookup: drop the previous ZIP code's nudges now, not when (or if) new ones arrive.
    cta.reset();
    syncZipToPageUrl(null);
    publishZipStatus(null);
    setZip(clean);
    if (!isCompleteZip(clean)) {
      setCheck({ status: "error", message: "Enter a valid 5-digit ZIP code." });
      return;
    }
    setCheck({ status: "checking" });
    setSubmit({ status: "idle" });
    try {
      const res = await fetch(`/api/territory/check?zip=${encodeURIComponent(clean)}`, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        setCheck({ status: "error", message: "Couldn't check that territory — try again." });
        return;
      }
      const data = (await res.json()) as {
        zip: string;
        valid: boolean;
        available: boolean;
        totalClaimed: number;
        message: string;
        city?: string | null;
        state?: string | null;
        signupUrl?: string | null;
        demand?: { total?: number; buyers?: number } | null;
        market?: unknown;
        loanDemand?: unknown;
        searchTraffic?: unknown;
        source?: string | null;
      };
      if (!data.valid) {
        setCheck({ status: "error", message: data.message });
        return;
      }
      setCheck({
        status: "result",
        zip: data.zip,
        available: data.available,
        totalClaimed: data.totalClaimed,
        message: data.message,
        city: data.city,
        state: data.state,
        signupUrl: data.signupUrl,
        demandTotal: data.demand?.total ?? null,
        market: toZipMarketView(data.market),
        loanDemand: toLoanDemandView(data.loanDemand),
        searchTraffic: toSearchTrafficView(data.searchTraffic),
        source: data.source,
      });
      // Never propagate an unavailable ZIP into the pricing CTAs — a visitor could
      // otherwise pay for a territory the page just described as already claimed.
      if (data.available) syncZipToPageUrl(data.zip);
      publishZipStatus({ zip: data.zip, available: data.available, city: data.city, state: data.state });
      trackZipCodeChecked(source, data.available);
      track("zip_check", { zip: data.zip, available: data.available, source });
      trackFunnel("zip_check_completed", { source, path: window.location.pathname, available: data.available });
      if (!data.available) void loadNeighbors(data.zip);
      void enrichWithIntelligence(data.zip, data.available, data.demand?.total ?? undefined);
    } catch {
      setCheck({ status: "error", message: "Couldn't reach the territory service — try again." });
    }
  }

  function clearNeighbors() {
    neighborRequest.current?.abort();
    setNeighbors(null);
  }

  /** Best effort: a locked ZIP code still gets a result if this lookup fails or finds nothing. */
  async function loadNeighbors(lockedZip: string) {
    const request = new AbortController();
    neighborRequest.current?.abort();
    neighborRequest.current = request;
    const timeout = window.setTimeout(() => request.abort(), 15_000);
    try {
      const { signal } = request;
      const res = await fetch(`/api/territory/neighbors?zip=${encodeURIComponent(lockedZip)}`, { signal });
      if (!res.ok) return;
      const data = (await res.json()) as { neighbors?: OpenNeighbor[] };
      if (signal.aborted) return;
      const list = (data.neighbors ?? []).filter((n) => isCompleteZip(n.zip)).slice(0, 3);
      setNeighbors({ forZip: lockedZip, list });
      if (list.length) track("zip_neighbors_shown", { zip: lockedZip, count: list.length, source });
    } catch {
      /** noop */
    } finally {
      window.clearTimeout(timeout);
      if (neighborRequest.current === request) neighborRequest.current = null;
    }
  }

  /** Best-effort personalization/CTA enrichment — never blocks the core check/reserve flow. */
  async function enrichWithIntelligence(zipValue: string, available: boolean, demandTotal?: number) {
    const personalizeResult = await personalization.generate(zipValue);
    if (!personalizeResult?.ok) return;
    await cta.generate({
      zip: zipValue,
      county: personalizeResult.zipContext?.county,
      available,
      demandTotal,
      personalization: personalizeResult.personalization,
    });
  }

  async function submitReservation(e: React.FormEvent) {
    e.preventDefault();
    if (submit.status === "submitting") return;
    if (!form.name.trim() || !form.workEmail.trim()) {
      setSubmit({ status: "error", message: "Please enter your name and work email." });
      return;
    }
    if (!consent) {
      setSubmit({ status: "error", message: "Please confirm you agree to be contacted." });
      return;
    }
    setSubmit({ status: "submitting" });
    try {
      const { data } = await postJson<{ ok?: boolean; error?: string; message?: string; id?: string; demoUrl?: string }>(
        "/api/demo-request",
        {
          ...form,
          role: "Loan officer",
          zip: check.status === "result" ? check.zip : zip,
          source,
          consent,
        },
      );
      if (!data?.ok) {
        setSubmit({ status: "error", message: data?.error ?? "Something went wrong — try again." });
        return;
      }
      track("generate_lead", { source, method: "territory_reservation" });
      setSubmit({
        status: "done",
        message: data.message ?? "Your self-serve demo is on its way to your inbox.",
        id: data.id,
        demoUrl: data.demoUrl ? new URL(data.demoUrl).pathname + new URL(data.demoUrl).search : undefined,
      });
      setDetailsState("idle");
    } catch {
      setSubmit({ status: "error", message: "Network error — try again in a moment." });
    }
  }

  /** Step 2 (optional): company and team size, saved onto the inquiry just created. */
  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    if (submit.status !== "done" || !submit.id || detailsState === "saving") return;
    if (!details.company.trim() && !details.monthlyLeadVolume) {
      setDetailsState("skipped");
      return;
    }
    setDetailsState("saving");
    // Step 2 is optional and the inquiry is already saved, so a failure never blocks the
    // visitor; it just isn't reported (or tracked) as saved.
    let saved = false;
    try {
      const res = await fetch("/api/demo-request", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: submit.id, ...details }),
        signal: AbortSignal.timeout(15_000),
      });
      saved = res.ok;
    } catch {
      saved = false;
    }
    if (saved) track("lead_details_added", { source, team_size: details.monthlyLeadVolume || undefined });
    setDetailsState(saved ? "saved" : "failed");
  }

  // Only nudges built for the ZIP code on screen, and not the demand line (shown above already).
  const activeCta = ctaForZip(cta.data, check.status === "result" ? check.zip : null);
  const activeNudges = activeCta ? nudgesWithoutDemand(activeCta).slice(0, 2) : [];
  const showForm = check.status === "result";
  const claimed = check.status === "result" && !check.available;
  // An available ZIP prefills onboarding. The lock still requires the first payment.
  const signupHref = freeSignupHref("zip", check.status === "result" && check.available ? check.zip : undefined);
  const resultTitle =
    check.status === "result"
      ? check.available
        ? `ZIP code ${check.zip} is available. No YPN USA loan officer holds it right now.`
        : `ZIP code ${check.zip} is claimed by another YPN USA loan officer. You can join the waitlist or check a ZIP code nearby.`
      : "";

  const ready = isCompleteZip(zip);
  const checking = check.status === "checking";
  const openNearby = check.status === "result" && !check.available && neighbors?.forZip === check.zip ? neighbors.list : [];

  return (
    <div
      data-cerebro-avoid
      className="w-full rounded-3xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl shadow-slate-900/10 sm:p-6 md:p-8"
    >
      <label htmlFor={zipInputId} className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-800">
        Is your ZIP code open? Free, instant, no login
      </label>
      {/* The row wraps, and the ZIP code box keeps room for a full 5-digit ZIP code: in narrow
          cards (homepage hero, /pricing) the long button used to squeeze it to about 78px.
          On one line the box takes nearly all spare width (grow 999 vs 1); once the button
          wraps to its own line, it fills that line. */}
      <div className="mt-3 flex flex-wrap gap-2 sm:gap-3">
        <ZipInput
          id={zipInputId}
          inputRef={zipInputRef}
          value={zip}
          onValueChange={(next) => {
            setZip(next);
            if (check.status === "error") setCheck({ status: "idle" });
          }}
          onEnter={() => void runCheck()}
          invalid={check.status === "error"}
          describedBy={zipHintId}
          placeholder="e.g. 93618"
          className="min-h-[52px] min-w-[8.5rem] flex-[999_1_8.5rem] rounded-2xl border border-slate-400 bg-white px-4 py-3 text-base font-semibold tracking-wide text-slate-900 placeholder:font-normal placeholder:text-slate-500"
        />
        <button
          type="button"
          onClick={() => void runCheck()}
          disabled={checking}
          data-ready={ready ? "true" : "false"}
          className={`min-h-[52px] shrink-0 grow whitespace-nowrap rounded-2xl border-2 border-emerald-700 px-4 py-3 text-base font-bold transition duration-200 disabled:cursor-wait disabled:opacity-70 sm:px-6 ${
            ready ? "bg-emerald-700 text-white shadow-lg shadow-emerald-900/20 hover:bg-emerald-800" : "bg-white text-emerald-800 hover:bg-emerald-50"
          }`}
          aria-busy={checking}
        >
          {checking ? (
            "Checking…"
          ) : (
            <>
              <span className="sm:hidden">Check ZIP code</span>
              <span className="hidden sm:inline">Check ZIP code availability</span>
            </>
          )}
        </button>
      </div>
      <ZipHint
        id={zipHintId}
        zip={zip}
        error={check.status === "error" ? check.message : null}
        idleText="Checking is free and doesn't reserve anything."
      />

      <div aria-live="polite" role="status">
        {checking ? (
          <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
            <div className="animate-pulse space-y-3">
              <div className="h-4 w-3/5 rounded-full bg-slate-300" />
              <div className="h-3 w-full rounded-full bg-slate-200" />
              <div className="h-9 w-40 rounded-full bg-emerald-200" />
            </div>
          </div>
        ) : null}

        {check.status === "result" ? (
          <div
            className={`mt-3 rounded-2xl border px-4 py-4 text-sm font-medium ${
              check.available ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50"
            }`}
          >
            <p
              className={`inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.08em] ${
                check.available ? "bg-emerald-700 text-white" : "bg-amber-600 text-white"
              }`}
            >
              {zipStatusBadge(check.available)}
            </p>
            {check.city && check.state ? (
              <p className="mt-2 text-base font-bold text-slate-900">
                {check.zip} · {check.city}, {check.state}
              </p>
            ) : null}
            <p className={`mt-1 font-semibold ${check.available ? "text-emerald-950" : "text-amber-950"}`}>{resultTitle}</p>
            {check.available ? (
              <div className="mt-3">
                <p className="text-[12px] font-semibold text-slate-800">Cerebro qualifies borrowers here for:</p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Loan programs Cerebro handles">
                  {LOAN_FLOWS.map((flow) => (
                    <li key={flow} className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[12px] font-semibold text-emerald-900">
                      {flow}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <ZipMarketSnapshot market={check.market ?? null} demandTotal={check.demandTotal} className="mt-3" />
            <ZipLoanDemandCard demand={check.loanDemand ?? null} className="mt-3" />
            <ZipSearchTrafficCard zip={check.zip} traffic={check.searchTraffic ?? null} className="mt-3" />
            {claimedCountLine(check.totalClaimed) ? (
              <p className="mt-2 text-xs uppercase tracking-[0.2em] text-slate-600">
                {claimedCountLine(check.totalClaimed)}
              </p>
            ) : null}
            {check.available ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {/* No checkout here: the visitor sees every plan, including $0, before any payment page. */}
                <a
                  href={source === "pricing_hero" ? "#paid-plans" : `/pricing?zip=${check.zip}#paid-plans`}
                  onClick={() => track("zip_result_click", { cta: "compare_plans", source })}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-emerald-700 px-5 py-3 text-center text-sm font-bold text-white transition duration-200 hover:bg-emerald-800 sm:col-span-2"
                >
                  Compare Plans
                </a>
                <a
                  href={signupHref}
                  onClick={() => track("sign_up_click", { plan: "free", source })}
                  className="sm:col-span-2 inline-flex min-h-[48px] items-center justify-center rounded-full border border-slate-400 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-900 transition hover:bg-slate-50"
                >
                  Explore Free ($0)
                </a>
                <Link
                  href="/demo"
                  onClick={() => track("zip_result_click", { cta: "see_cerebro", source })}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full px-5 py-3 text-center whitespace-nowrap text-sm font-semibold text-violet-800 underline underline-offset-2 hover:text-violet-950 sm:col-span-2"
                >
                  See How Cerebro Works
                </Link>
              </div>
            ) : (
              <>
                {openNearby.length ? (
                  <div className="mt-4">
                    <p className="text-[13px] font-semibold text-slate-900">Open ZIP codes nearby. Tap one to check it:</p>
                    <ul className="mt-2 grid gap-2">
                      {openNearby.map((n) => (
                        <li key={n.zip}>
                          <button
                            type="button"
                            onClick={() => {
                              track("zip_neighbor_click", { from_zip: check.zip, zip: n.zip, source });
                              void runCheck(n.zip);
                            }}
                            className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-emerald-700 bg-white px-4 py-2 text-left text-sm transition hover:bg-emerald-50"
                          >
                            <span className="min-w-0">
                              <span className="font-bold text-slate-900">{n.zip}</span>{" "}
                              <span className="text-slate-700">
                                {n.city}, {n.state}
                              </span>
                            </span>
                            <span className="shrink-0 text-[12px] font-semibold text-emerald-800">
                              {n.miles < 1 ? "under 1 mi" : `about ${Math.round(n.miles)} mi`} · open →
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={tryAnotherZip}
                  className={`mt-3 inline-flex min-h-[48px] items-center justify-center rounded-full px-5 py-3 text-sm font-bold transition duration-200 ${
                    openNearby.length
                      ? "border border-slate-400 bg-white text-slate-900 hover:bg-slate-50"
                      : "bg-emerald-700 text-white hover:bg-emerald-800"
                  }`}
                >
                  {openNearby.length ? "Check a different ZIP code" : "Check another ZIP code"}
                </button>
                <a href={signupHref} className="ml-3 inline-flex min-h-[48px] items-center text-sm font-semibold text-violet-800 underline">
                  Explore Free ($0)
                </a>
              </>
            )}
            <p className="mt-2 text-[12px] text-slate-700">
              {check.available
                ? ZIP_EXCLUSIVITY_NOTE
                : "Join the waitlist below and we'll tell you if this ZIP code opens up."}
            </p>
            {activeNudges.length ? (
              <ul className="mt-3 space-y-1 text-[12px] leading-5 text-slate-700">
                {activeNudges.map((nudge) => (
                  <li key={nudge}>{nudge}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      {showForm && submit.status !== "done" ? (
        <form onSubmit={submitReservation} className="mt-6 grid gap-3" noValidate>
          <p className="text-sm font-semibold text-slate-900">
            {claimed ? "Join the waitlist for this ZIP code" : `Prefer email? Get the details for ZIP code ${check.zip}`}
          </p>

          <Field
            label="Full name"
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            autoComplete="name"
            required
          />
          <Field
            label="Work email"
            type="email"
            inputMode="email"
            value={form.workEmail}
            onChange={(v) => setForm((f) => ({ ...f, workEmail: v }))}
            autoComplete="email"
            required
          />
          <Field
            label="Mobile phone (optional)"
            type="tel"
            inputMode="tel"
            value={form.phone}
            onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
            autoComplete="tel"
          />

          <label className="flex items-start gap-3 text-xs leading-5 text-slate-700">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              required
              className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
            />
            YPN USA may contact me by email and, if provided, phone about this request. We do not
            send text messages from this form.
          </label>

          {submit.status === "error" ? (
            <p role="alert" className="text-sm font-semibold text-rose-700">{submit.message}</p>
          ) : null}

          <button
            type="submit"
            disabled={submit.status === "submitting"}
            className="mt-1 min-h-[52px] rounded-2xl border border-slate-400 bg-white px-6 py-3 text-base font-bold text-slate-900 transition duration-200 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            {submit.status === "submitting"
              ? "Sending…"
              : claimed
                ? "Join the waitlist"
                : `Send me ZIP code ${check.zip} details`}
          </button>
          <p className="text-xs text-slate-600">Takes about 20 seconds. This does not reserve a ZIP code.</p>
        </form>
      ) : null}

      {submit.status === "done" ? (
        <div className="mt-6 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-5">
          <p className="text-center text-sm font-semibold uppercase tracking-[0.2em] text-emerald-900">
            {claimed ? "Waitlist request received" : "Request received"}
          </p>
          <p className="mt-2 text-center text-sm font-semibold text-emerald-950">{submit.message}</p>
          {submit.demoUrl ? (
            <p className="mt-4 text-center">
              <a
                href={submit.demoUrl}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-emerald-800 px-6 py-2 text-sm font-semibold text-white transition hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Start your demo now
              </a>
            </p>
          ) : null}

          {submit.id && (detailsState === "idle" || detailsState === "saving") ? (
            <form onSubmit={saveDetails} className="mt-5 border-t border-emerald-200 pt-4">
              <p className="text-sm font-semibold text-slate-900">Optional: help us prepare</p>
              <fieldset className="mt-3">
                <legend className="text-xs font-medium text-slate-700">Team size</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {VOLUME_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={details.monthlyLeadVolume === opt}
                      onClick={() => setDetails((d) => ({ ...d, monthlyLeadVolume: d.monthlyLeadVolume === opt ? "" : opt }))}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        details.monthlyLeadVolume === opt
                          ? "border-emerald-700 bg-emerald-700 text-white"
                          : "border-slate-400 bg-white text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="mt-3">
                <Field
                  label="Company or brokerage (optional)"
                  value={details.company}
                  onChange={(v) => setDetails((d) => ({ ...d, company: v }))}
                  autoComplete="organization"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={detailsState === "saving"}
                  className="min-h-[44px] rounded-full bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60"
                >
                  {detailsState === "saving" ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsState("skipped")}
                  className="min-h-[44px] px-2 text-sm font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900"
                >
                  Skip
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-4 text-center">
              {detailsState === "saved" ? (
                <p className="text-xs text-emerald-900">Thanks, that helps us prepare.</p>
              ) : detailsState === "failed" ? (
                <p role="status" className="text-xs text-amber-900">
                  We couldn&rsquo;t save those extra details, but your request is in. We&rsquo;ll ask when we reach out.
                </p>
              ) : null}
              <a
                href={signupHref}
                className="mt-3 inline-flex min-h-[48px] items-center justify-center rounded-full bg-emerald-700 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-800"
              >
                Explore Free ($0)
              </a>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  inputMode,
  autoComplete,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-800">
      {label}
      {required ? <span className="text-rose-700"> *</span> : null}
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required={required}
        className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base text-slate-900"
      />
    </label>
  );
}
