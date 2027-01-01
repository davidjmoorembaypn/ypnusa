"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ZipInput } from "@/components/zip-input";
import { useSeat } from "@/components/claim-zip/seat-context";
import { WaitlistForm } from "@/components/claim-zip/waitlist-form";
import { payNowUrlForTier } from "@/lib/checkout";
import { MONTHLY_CHECKOUT_NOTE } from "@/lib/claim-copy";
import { trackSeatChecked, trackSeatClaimClicked } from "@/lib/conversion-events";
import { CHECKER_INPUT_ID, CLAIM_PAGE_SOURCE, SEAT_COPY, seatResultFrom, seatText, type SeatStatus } from "@/lib/zip-seat";
import { fetchTerritoryCheck, isCompleteZip, publishZipStatus, rememberOpenZip, sanitizeZip } from "@/lib/zip-session";

const INVALID_ZIP = "Enter a valid 5-digit ZIP code.";
const CHECK_FAILED = "We could not check that ZIP code right now. Nothing is wrong with what you typed. Please try again in a moment.";

/** Claimed is grey on purpose: the page says "if it is grey, it is gone". */
const TONE: Readonly<Record<SeatStatus, { box: string; badge: string }>> = {
  open: { box: "border-emerald-400 bg-emerald-50", badge: "bg-emerald-700 text-white" },
  claimed: { box: "border-slate-400 bg-slate-200", badge: "bg-slate-700 text-white" },
  not_open: { box: "border-violet-300 bg-violet-50", badge: "border border-violet-700 bg-white text-violet-900" },
};

const ACTION =
  "mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-emerald-700 px-5 py-3 text-center text-base font-bold text-white transition hover:bg-emerald-800 sm:w-auto";

export function SeatChecker() {
  const hintId = useId();
  const { seat, setSeat } = useSeat();
  const [zip, setZip] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  // A shared link can carry a ZIP code (?zip=93618): check it right away, so nobody types it twice.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fromUrl = new URLSearchParams(window.location.search).get("zip");
    if (fromUrl && isCompleteZip(fromUrl)) void Promise.resolve().then(() => check(fromUrl));
    // One-time mount effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function check(raw: string) {
    if (checking) return;
    const clean = sanitizeZip(raw);
    setZip(clean);
    setSeat(null);
    setWaitlistOpen(false);
    // Forget the last open ZIP code first, so a checkout button never carries one this check did not confirm.
    rememberOpenZip(null);
    publishZipStatus(null);
    if (!isCompleteZip(clean)) {
      setError(INVALID_ZIP);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setChecking(true);
    try {
      const result = seatResultFrom(clean, await fetchTerritoryCheck(clean));
      if (!result) throw new Error("unreadable seat status");
      setSeat(result);
      trackSeatChecked(CLAIM_PAGE_SOURCE, result.status);
      if (result.status === "open") rememberOpenZip(result.zip);
      if (result.status !== "not_open") {
        publishZipStatus({ zip: result.zip, available: result.status === "open", city: result.city, state: result.state });
      }
    } catch {
      setError(CHECK_FAILED);
    } finally {
      setChecking(false);
    }
  }

  const copy = seat ? SEAT_COPY[seat.status] : null;
  const checkoutUrl = seat?.status === "open" ? payNowUrlForTier("elite", seat.zip) : null;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-900/10 sm:p-6">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void check(zip);
        }}
      >
        <label htmlFor={CHECKER_INPUT_ID} className="text-base font-semibold text-slate-900">
          Enter your ZIP code
        </label>
        <div className="mt-2 flex flex-wrap gap-2 sm:gap-3">
          <ZipInput
            id={CHECKER_INPUT_ID}
            inputRef={inputRef}
            value={zip}
            onValueChange={(next) => {
              setZip(next);
              if (error) setError(null);
            }}
            invalid={error === INVALID_ZIP}
            describedBy={hintId}
            placeholder="e.g. 93618"
            className="min-h-[52px] min-w-[8.5rem] flex-[999_1_8.5rem] scroll-mt-48 rounded-2xl border border-slate-500 bg-white px-4 py-3 text-lg font-semibold tracking-wide text-slate-900 placeholder:font-normal placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={checking}
            aria-busy={checking}
            className="min-h-[52px] shrink-0 grow whitespace-nowrap rounded-2xl bg-emerald-700 px-5 py-3 text-base font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
          >
            {checking ? "Checking…" : "Check My ZIP Code"}
          </button>
        </div>
        <p id={hintId} role="alert" className={error ? "mt-2 text-sm font-semibold text-rose-700" : "sr-only"}>
          {error}
        </p>
      </form>

      {/* Always in the page, so a screen reader announces the result when it arrives. */}
      <div role="status" aria-live="polite">
        {seat && copy ? (
          <div data-seat-status={seat.status} className={`mt-4 rounded-2xl border px-4 py-4 ${TONE[seat.status].box}`}>
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-800">
              <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${TONE[seat.status].badge}`}>{copy.label}</span>
              {seat.city && seat.state ? (
                <span className="font-semibold">
                  {seat.zip} · {seat.city}, {seat.state}
                </span>
              ) : null}
            </p>
            <p className="mt-2 text-base font-semibold text-slate-900">{seatText(copy.message, seat.zip)}</p>
          </div>
        ) : null}
      </div>

      {seat && copy && checkoutUrl ? (
        <>
          <a href={checkoutUrl} onClick={() => trackSeatClaimClicked(CLAIM_PAGE_SOURCE, seat.status)} className={ACTION}>
            {seatText(copy.button, seat.zip)}
          </a>
          <p className="mt-2 text-xs leading-5 text-slate-700">{MONTHLY_CHECKOUT_NOTE}</p>
        </>
      ) : null}

      {seat && copy && seat.status !== "open" ? (
        waitlistOpen ? (
          <WaitlistForm key={seat.zip} seat={seat} />
        ) : (
          <button type="button" onClick={() => setWaitlistOpen(true)} className={ACTION}>
            {copy.button}
          </button>
        )
      ) : null}

      <p className="mt-4 text-xs leading-5 text-slate-700">
        Free to check. No card required. Exclusive means the only paid YPN USA seat shown for that ZIP code — not an exclusive right
        to lend or advertise in that area.
      </p>
    </div>
  );
}
