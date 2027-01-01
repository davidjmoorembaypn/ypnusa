"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSeat } from "@/components/claim-zip/seat-context";
import { ShareLinks } from "@/components/share/share-links";
import { track } from "@/lib/track";
import { CLAIM_PAGE_URL, claimShareText, claimedPlace } from "@/lib/zip-seat";

const BUTTON =
  "inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-bold transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600";

const neverChanges = () => () => {};

/**
 * The "I claimed [city]" card and post. The city is the one the ledger gave for the ZIP code checked
 * on this page, never a made-up one, and nothing is posted or sent: the buttons copy the words or
 * open the visitor's own share sheet.
 */
export function ShareClaim() {
  const { seat } = useSeat();
  const canShare = useSyncExternalStore(neverChanges, () => typeof navigator.share === "function", () => false);
  const [note, setNote] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const place = seat && seat.status !== "not_open" ? claimedPlace(seat) : null;
  const text = claimShareText(place ?? "[city]");

  function say(message: string) {
    setNote(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(""), 4000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      track("share", { method: "copy_claim_post", item_id: CLAIM_PAGE_URL });
      say("Post copied");
    } catch {
      say("Copying is blocked here. Select the words above and copy them.");
    }
  }

  async function nativeShare() {
    try {
      // The address is already in the text, so it is not passed a second time.
      await navigator.share({ text });
      track("share", { method: "native_claim_post", item_id: CLAIM_PAGE_URL });
    } catch {
      /** The visitor closed their share sheet: nothing to report. */
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2 md:items-center">
      <div className="flex aspect-[1.91/1] flex-col justify-between rounded-3xl border-2 border-violet-700 bg-gradient-to-br from-white to-violet-100 p-5 sm:p-7" data-share-card="">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-800">YPN USA territory map</p>
        <p className="text-balance text-2xl font-semibold leading-tight text-slate-900 sm:text-3xl">I claimed {place ?? "[city]"} on YPN USA</p>
        <p className="text-sm font-semibold text-slate-700">ypnus.com/claim-your-zip-code</p>
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-900">
          {place ? "Preview. Post it once your claim is confirmed." : "Check your ZIP code at the top of this page and your city fills in here."}
        </p>
        <p className="mt-3 select-all rounded-2xl border border-slate-300 bg-white p-4 text-sm leading-6 text-slate-800" data-share-text="">
          {text}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" disabled={!place} onClick={() => void copy()} className={`${BUTTON} border-violet-700 bg-violet-700 text-white hover:bg-violet-800`}>
            Copy the post
          </button>
          {canShare ? (
            <button type="button" disabled={!place} onClick={() => void nativeShare()} className={`${BUTTON} border-slate-500 bg-white text-slate-900 hover:bg-slate-50`}>
              Share…
            </button>
          ) : null}
          <span role="status" className="text-sm font-semibold text-emerald-800">
            {note}
          </span>
        </div>
      </div>
      <ShareLinks url={CLAIM_PAGE_URL} title="Mortgage Loan Officers: is your ZIP code still open?" label="Share this page" className="md:col-span-2" />
    </div>
  );
}
