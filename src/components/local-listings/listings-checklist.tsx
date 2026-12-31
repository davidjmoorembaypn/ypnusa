"use client";

import { useEffect, useRef, useState } from "react";
import { AssistantChat, CEREBRO_REPLIED_EVENT } from "@/components/assistant/assistant-chat";
import { ListingGuide } from "./listing-guide";
import { track } from "@/lib/track";
import type { ListingPack } from "@/lib/listing-packs";
import type { AddressField, ListingsAddress } from "@/lib/local-listings";

const STATES =
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY GU VI".split(
    " ",
  );

type SaveBody = { address?: ListingsAddress; hideAddress?: boolean; done?: string[]; waiting?: string[] };

type Listings = { address?: ListingsAddress; hideAddress: boolean; done: string[]; waiting?: string[] };

/**
 * Free listings, one small step at a time: the address once, then one site on screen with one
 * button to press, and Cerebro beside it for anything unexpected. Google and Bing are the job;
 * the other sites stay folded away until the officer wants them.
 */
export function ListingsChecklist({
  initialPacks,
  initialAddress,
  initialHideAddress,
  initialDone,
  initialWaiting,
  mainIds,
}: {
  initialPacks: ListingPack[];
  initialAddress?: ListingsAddress;
  initialHideAddress: boolean;
  initialDone: string[];
  initialWaiting: string[];
  /** The sites that matter first (MAIN_LISTING_IDS). */
  mainIds: readonly string[];
}) {
  const [packs, setPacks] = useState(initialPacks);
  const [address, setAddress] = useState<ListingsAddress>(
    initialAddress ?? { street: "", street2: "", city: "", state: "", zip: "" },
  );
  // The last saved address and setting, so Cancel can put back what the copy-ready details show.
  const [saved, setSaved] = useState<{ address: ListingsAddress; hideAddress: boolean } | null>(
    initialAddress ? { address: initialAddress, hideAddress: initialHideAddress } : null,
  );
  const [editingAddress, setEditingAddress] = useState(!initialAddress);
  const [hideAddress, setHideAddress] = useState(initialHideAddress);
  const [done, setDone] = useState<string[]>(initialDone);
  const [waiting, setWaiting] = useState<string[]>(initialWaiting);
  /** A site the officer picked themselves; otherwise the next one in order. */
  const [picked, setPicked] = useState<string | null>(null);
  const [stepLabel, setStepLabel] = useState<string | undefined>(undefined);
  /** True once a site is open in its own window on the right half of the screen. */
  const [beside, setBeside] = useState(false);
  const guideRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: AddressField } | null>(null);

  async function save(body: SaveBody): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/local-listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok: true; listings: Listings; packs: ListingPack[] | null }
        | { ok: false; error: string; field?: AddressField }
        | null;
      if (!data || !data.ok) {
        setError({ message: data && !data.ok ? data.error : "We couldn't save that. Please try again.", field: data && !data.ok ? data.field : undefined });
        return false;
      }
      setDone(data.listings.done);
      setWaiting(data.listings.waiting ?? []);
      setHideAddress(data.listings.hideAddress);
      if (data.packs) setPacks(data.packs);
      return true;
    } catch {
      setError({ message: "You seem to be offline. Please try again." });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveAddress(event: React.FormEvent) {
    event.preventDefault();
    const submitted = { address, hideAddress };
    const ok = await save(submitted);
    if (ok) {
      setAddress(submitted.address);
      setSaved(submitted);
      setEditingAddress(false);
      track("listings_address_saved", {});
    }
  }

  // Cerebro can tick a site done from the chat, so re-read the list after each reply.
  useEffect(() => {
    async function refresh() {
      try {
        const response = await fetch("/api/local-listings");
        const data = (await response.json()) as { ok: boolean; listings: Listings | null; packs: ListingPack[] | null };
        if (!data.ok || !data.listings) return;
        setDone(data.listings.done);
        setWaiting(data.listings.waiting ?? []);
        if (data.packs) setPacks(data.packs);
      } catch {
        /** the page still works with what it has */
      }
    }
    window.addEventListener(CEREBRO_REPLIED_EVENT, refresh);
    return () => window.removeEventListener(CEREBRO_REPLIED_EVENT, refresh);
  }, []);

  function show(siteId: string | null) {
    setPicked(siteId);
    setStepLabel(undefined);
    requestAnimationFrame(() => guideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function finish(siteId: string) {
    if (!(await save({ done: [...done, siteId], waiting }))) return;
    track("listings_site_done", { site: siteId });
    show(null);
  }

  async function wait(siteId: string) {
    if (!(await save({ waiting: [...waiting, siteId] }))) return;
    track("listings_site_waiting", { site: siteId });
    show(null);
  }

  const mainPacks = packs.filter((pack) => mainIds.includes(pack.siteId));
  const extraPacks = packs.filter((pack) => !mainIds.includes(pack.siteId));
  const isOpen = (pack: ListingPack) => !done.includes(pack.siteId) && !waiting.includes(pack.siteId);
  const mainDone = mainPacks.filter((pack) => done.includes(pack.siteId)).length;
  // Bing copies a finished Google listing, so while Google's code is on its way there is nothing to do.
  const nextMain = waiting.includes(mainPacks[0]?.siteId) ? undefined : mainPacks.find(isOpen);
  const current = packs.find((pack) => pack.siteId === picked && !done.includes(pack.siteId)) ?? nextMain;
  const ready = !editingAddress || Boolean(saved);
  const waitingPacks = packs.filter((pack) => waiting.includes(pack.siteId) && pack.siteId !== current?.siteId);
  const nextExtra = extraPacks.find((pack) => isOpen(pack) && !pack.optional);
  const fieldClass = (field: AddressField) =>
    `mt-1 w-full rounded-xl border px-3 py-2 text-sm ${error?.field === field ? "border-rose-400" : "border-slate-300"}`;

  const errorNote = error ? (
    <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
      {error.message}
    </p>
  ) : null;

  return (
    <div className="mt-6 space-y-5">
      <section aria-labelledby="listings-address" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="listings-address" className="text-lg font-semibold">
          {saved ? "Your business address" : "First, where do you work?"}
        </h2>
        {editingAddress ? (
          <p className="mt-1 text-sm text-slate-600">You type this once. Cerebro uses it everywhere. No P.O. boxes, please.</p>
        ) : null}
        {editingAddress ? (
          <form onSubmit={saveAddress} className="mt-4 grid gap-3 sm:grid-cols-6" noValidate>
            <label className="text-sm font-medium sm:col-span-4">
              Street address
              <input
                className={fieldClass("street")}
                value={address.street}
                onChange={(e) => setAddress({ ...address, street: e.target.value })}
                autoComplete="address-line1"
                required
              />
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              Suite or unit <span className="font-normal text-slate-500">(optional)</span>
              <input
                className={fieldClass("street2")}
                value={address.street2 ?? ""}
                onChange={(e) => setAddress({ ...address, street2: e.target.value })}
                autoComplete="address-line2"
              />
            </label>
            <label className="text-sm font-medium sm:col-span-3">
              City
              <input
                className={fieldClass("city")}
                value={address.city}
                onChange={(e) => setAddress({ ...address, city: e.target.value })}
                autoComplete="address-level2"
                required
              />
            </label>
            <label className="text-sm font-medium sm:col-span-1">
              State
              <select
                className={fieldClass("state")}
                value={address.state}
                onChange={(e) => setAddress({ ...address, state: e.target.value })}
                autoComplete="address-level1"
                required
              >
                <option value="">--</option>
                {STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium sm:col-span-2">
              ZIP code
              <input
                className={fieldClass("zip")}
                value={address.zip}
                onChange={(e) => setAddress({ ...address, zip: e.target.value.replace(/\D/g, "").slice(0, 5) })}
                inputMode="numeric"
                autoComplete="postal-code"
                required
              />
            </label>
            <label className="flex items-start gap-2 text-sm sm:col-span-6">
              <input
                type="checkbox"
                className="mt-1"
                checked={hideAddress}
                onChange={(e) => setHideAddress(e.target.checked)}
              />
              <span>
                I work from home. Keep my street address private.
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-60"
              >
                {saving ? "Saving…" : saved ? "Save address" : "Save and start"}
              </button>
              {saved ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setAddress(saved.address);
                    setHideAddress(saved.hideAddress);
                    setError(null);
                    setEditingAddress(false);
                  }}
                  className="text-sm font-semibold text-slate-600 disabled:opacity-60"
                >
                  Cancel
                </button>
              ) : null}
            </div>
          </form>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-800">
              {address.street}
              {address.street2 ? `, ${address.street2}` : ""}, {address.city}, {address.state} {address.zip}
              {hideAddress ? <span className="ml-2 text-slate-500">(street address hidden)</span> : null}
            </p>
            <button
              type="button"
              onClick={() => setEditingAddress(true)}
              className="text-sm font-semibold text-violet-800"
            >
              Change
            </button>
          </div>
        )}
        {editingAddress ? errorNote : null}
      </section>

      {ready ? (
        <div ref={guideRef} className="scroll-mt-32 space-y-5" data-beside={beside || undefined}>
          {waitingPacks.map((pack) => (
            <section key={pack.siteId} aria-label={`Waiting on ${pack.siteName}`} className="rounded-3xl border border-amber-300 bg-amber-50 p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-amber-950">Did your {pack.siteName} code come?</h2>
              <p className="mt-1 text-sm text-amber-950">
                {pack.siteId === mainIds[0]
                  ? "Nothing to do until it comes. After that, Bing takes about 3 minutes, because it copies Google."
                  : "Nothing to do until it comes."}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href={pack.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800"
                >
                  Yes, open {pack.siteName.split(" ")[0]} to enter it
                </a>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => finish(pack.siteId)}
                  className="min-h-11 rounded-full border border-slate-400 bg-white px-5 text-sm font-semibold text-slate-900 disabled:opacity-60"
                >
                  I entered it. All done
                </button>
              </div>
            </section>
          ))}

          {current ? (
            <ListingGuide
              key={`${current.siteId}-${current.imports ? "import" : "form"}`}
              pack={current}
              position={mainIds.includes(current.siteId) ? `${mainIds.indexOf(current.siteId) + 1} of ${mainIds.length}` : "Extra"}
              saving={saving}
              onDone={() => finish(current.siteId)}
              onWait={() => wait(current.siteId)}
              onStep={setStepLabel}
              onBeside={() => setBeside(true)}
            />
          ) : mainDone === mainPacks.length ? (
            <section className="rounded-3xl border border-emerald-300 bg-emerald-50 p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-emerald-950">Google and Bing are done. Nice work.</h2>
              <p className="mt-1 text-sm text-emerald-950">You can stop here. These were the two that matter most.</p>
              {nextExtra ? (
                <button
                  type="button"
                  onClick={() => show(nextExtra.siteId)}
                  className="mt-4 min-h-11 rounded-full border border-emerald-700 bg-white px-5 text-sm font-semibold text-emerald-950"
                >
                  Do one more: {nextExtra.siteName}, about {nextExtra.minutes} minutes
                </button>
              ) : null}
            </section>
          ) : null}
          {editingAddress ? null : errorNote}

          <section id="cerebro-chat" aria-label="Ask Cerebro" className="scroll-mt-32 overflow-hidden rounded-3xl border border-slate-200 bg-white">
            <AssistantChat
              mode="mlo_dashboard"
              tone="light"
              compactWhenEmpty
              title="Stuck? Ask Cerebro"
              emptyText={current ? `I can see you're on ${current.siteName}. Tell me what it says and I'll tell you what to press.` : "Ask me anything about your listings."}
              placeholder="Type what you see…"
              starterPrompts={current ? ["What do I press next?", "It's asking something that isn't here"] : ["What should I do next?"]}
              listingStep={current ? { site: current.siteId, label: stepLabel } : undefined}
            />
          </section>

          <details className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900">
              All my listings ({packs.filter((pack) => done.includes(pack.siteId)).length} of {packs.length} done)
            </summary>
            <p className="mt-2 text-sm text-slate-600">Google and Bing matter most. The rest are extras for a day you have time.</p>
            <ul className="mt-3 divide-y divide-slate-200">
              {packs.map((pack) => {
                const isDone = done.includes(pack.siteId);
                return (
                  <li key={pack.siteId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-sm text-slate-900">
                      {isDone ? "✓ " : ""}
                      {pack.siteName}
                      <span className="ml-2 text-slate-600">
                        {isDone ? "done" : waiting.includes(pack.siteId) ? "waiting for a code" : pack.optional ? "you can skip this one" : `about ${pack.minutes} minutes`}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => (isDone ? void save({ done: done.filter((id) => id !== pack.siteId) }) : show(pack.siteId))}
                      aria-label={isDone ? `Mark ${pack.siteName} not done` : `Start ${pack.siteName}`}
                      className="min-h-11 px-2 text-sm font-semibold text-violet-800 underline underline-offset-4 disabled:opacity-60"
                    >
                      {isDone ? "Undo" : "Start"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        </div>
      ) : null}
    </div>
  );
}
