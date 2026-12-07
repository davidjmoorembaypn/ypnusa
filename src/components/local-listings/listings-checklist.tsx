"use client";

import { useState } from "react";
import { track } from "@/lib/track";
import type { ListingPack } from "@/lib/listing-packs";
import type { AddressField, ListingsAddress } from "@/lib/local-listings";

const STATES =
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY GU VI".split(
    " ",
  );

type SaveBody = { address?: ListingsAddress; hideAddress?: boolean; done?: string[] };

function packText(pack: ListingPack): string {
  return pack.fields.map((field) => `${field.label}: ${field.value}`).join("\n");
}

function CopyButton({ value, label, text = "Copy" }: { value: string; label: string; text?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      track("listings_detail_copied", { field: label });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /** clipboard blocked: the value is still selectable on the page */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${label}`}
      className="shrink-0 rounded-full border border-violet-300 px-3 py-1 text-xs font-semibold text-violet-800 transition hover:bg-violet-50"
    >
      {copied ? "Copied" : text}
    </button>
  );
}

/**
 * Done-for-you listings: Cerebro has filled in every answer for each free directory. The officer
 * saves their business address once, then for each site follows only the steps a site requires
 * from the business owner (sign in, enter a code) and pastes Cerebro's answers.
 */
export function ListingsChecklist({
  initialPacks,
  initialAddress,
  initialHideAddress,
  initialDone,
}: {
  initialPacks: ListingPack[];
  initialAddress?: ListingsAddress;
  initialHideAddress: boolean;
  initialDone: string[];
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
        | { ok: true; listings: { done: string[]; hideAddress: boolean }; packs: ListingPack[] | null }
        | { ok: false; error: string; field?: AddressField }
        | null;
      if (!data || !data.ok) {
        setError({ message: data && !data.ok ? data.error : "We couldn't save that. Please try again.", field: data && !data.ok ? data.field : undefined });
        return false;
      }
      setDone(data.listings.done);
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

  async function toggleDone(siteId: string, checked: boolean) {
    const next = checked ? [...done, siteId] : done.filter((id) => id !== siteId);
    const previous = done;
    setDone(next);
    const ok = await save({ done: next });
    if (!ok) setDone(previous);
    else if (checked) track("listings_site_done", { site: siteId });
  }

  const doneCount = packs.filter((pack) => done.includes(pack.siteId)).length;
  const percent = Math.round((doneCount / packs.length) * 100);
  const next =
    packs.find((pack) => !done.includes(pack.siteId) && !pack.optional) ?? packs.find((pack) => !done.includes(pack.siteId));
  const minutesLeft = packs.filter((pack) => !done.includes(pack.siteId) && !pack.optional).reduce((sum, pack) => sum + pack.minutes, 0);
  const fieldClass = (field: AddressField) =>
    `mt-1 w-full rounded-xl border px-3 py-2 text-sm ${error?.field === field ? "border-rose-400" : "border-slate-300"}`;

  return (
    <div className="mt-8 space-y-8">
      <section aria-labelledby="listings-progress" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="listings-progress" className="text-lg font-semibold">
            {doneCount} of {packs.length} listings done
          </h2>
          <p className="text-3xl font-bold tracking-tight text-violet-700">{percent}%</p>
        </div>
        <div
          className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={packs.length}
          aria-valuenow={doneCount}
          aria-label="Free listings done"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-3 text-sm text-slate-700">
          {next
            ? `Cerebro has filled in every answer for all ${packs.length} sites. Next up: ${next.siteName}${minutesLeft ? `, about ${minutesLeft} minutes of your time left in all` : ""}.`
            : "You're listed everywhere. Cerebro keeps your details the same on every site."}
        </p>
      </section>

      <section aria-labelledby="listings-address" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="listings-address" className="text-lg font-semibold">
          1. Your business address
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Use the same address on every site. Directories don&rsquo;t accept a P.O. box.
        </p>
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
                I work from home. Remind me to hide my street address and show only the area I serve.
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save address"}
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
        {error ? (
          <p role="alert" className="mt-3 text-sm font-medium text-rose-700">
            {error.message}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="listings-sites" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="listings-sites" className="text-lg font-semibold">
          2. Your listings, filled in by Cerebro
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          For each site, do only &ldquo;Your part&rdquo;: sign in and enter the code the site sends. Paste Cerebro&rsquo;s
          answers when the form asks; they include your NMLS ID and Equal Housing wording.
        </p>
        <ol className="mt-4 space-y-3">
          {packs.map((pack, index) => {
            const isDone = done.includes(pack.siteId);
            const isNext = next?.siteId === pack.siteId;
            return (
              <li
                key={pack.siteId}
                className={`rounded-2xl border p-4 ${isDone ? "border-emerald-200 bg-emerald-50" : isNext ? "border-violet-300 bg-violet-50" : "border-slate-200 bg-slate-50"}`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900">
                      {index + 1}. {pack.siteName}
                      {isNext ? <span className="ml-2 rounded-full bg-violet-700 px-2 py-0.5 text-xs font-semibold text-white">Next</span> : null}
                      {pack.optional && !isDone ? <span className="ml-2 text-xs font-medium text-slate-500">(optional for you)</span> : null}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">About {pack.minutes} minutes of your time</p>
                    {pack.cerebroNote ? <p className="mt-1 text-sm text-violet-900">Cerebro: {pack.cerebroNote}</p> : null}
                  </div>
                  <label className="flex shrink-0 items-center gap-2 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={isDone}
                      disabled={saving}
                      onChange={(e) => toggleDone(pack.siteId, e.target.checked)}
                    />
                    Done
                  </label>
                </div>

                {!isDone ? (
                  <>
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Your part</p>
                      <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-800">
                        {pack.yourPart.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <a
                        href={pack.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => track("listings_site_opened", { site: pack.siteId })}
                        className="rounded-full bg-violet-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-800"
                      >
                        Open {pack.siteName.split(" ")[0]}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                      <CopyButton value={packText(pack)} label={`all answers for ${pack.siteName}`} text="Copy all answers" />
                    </div>
                  </>
                ) : null}

                <details className="mt-3" open={isNext}>
                  <summary className="cursor-pointer text-sm font-semibold text-violet-800">
                    Cerebro&rsquo;s answers for {pack.siteName}
                  </summary>
                  <dl className="mt-2 divide-y divide-slate-200">
                    {pack.fields.map((field) => (
                      <div key={field.label} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{field.label}</dt>
                          <dd className="mt-1 whitespace-pre-line break-words text-sm text-slate-900">{field.value}</dd>
                          {field.note ? <dd className="mt-1 text-xs text-slate-500">{field.note}</dd> : null}
                        </div>
                        <CopyButton value={field.value} label={`${pack.siteName} ${field.label}`} />
                      </div>
                    ))}
                  </dl>
                </details>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
