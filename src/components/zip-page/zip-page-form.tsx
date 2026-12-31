"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { ZipPageSettings } from "@/lib/types";

const input = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";
const box = "mt-1 h-5 w-5 shrink-0 accent-violet-700";

/** What a loan officer shows on their ZIP code pages. Empty fields turn that part off. */
export function ZipPageForm({ settings, watchers }: { settings?: ZipPageSettings; watchers: Array<{ zip: string; count: number }> | null }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState("busy");
    setError("");
    try {
      const response = await fetch("/api/zip-page", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewsUrl: form.get("reviewsUrl"), mapEmbed: form.get("mapEmbed"), ownProfile: form.get("ownProfile") === "on", paymentEstimate: form.get("paymentEstimate") === "on", hideFromAlerts: watchers ? form.get("nameOnAlerts") !== "on" : settings?.hideFromAlerts }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) throw new Error(data?.error || "That didn't save. Please try again.");
      setState("saved");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That didn't save. Please try again.");
      setState("idle");
    }
  }

  return (
    <form onSubmit={save} onChange={() => setState((now) => (now === "saved" ? "idle" : now))} className="grid gap-6">
      <fieldset className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <legend className="sr-only">Google reviews</legend>
        <div>
          <h2 className="text-lg font-semibold">Google reviews</h2>
          <p className="mt-1 text-sm leading-6 text-slate-700">Buyers see your real Google reviews. Leave both boxes empty and nothing shows.</p>
        </div>
        <label className="text-sm font-medium text-slate-800">
          Link to your Google profile
          <input name="reviewsUrl" defaultValue={settings?.reviewsUrl} inputMode="url" autoComplete="off" placeholder="https://maps.app.goo.gl/..." className={input} />
          <span className="mt-1 block font-normal text-slate-600">Open your business in Google Maps, press Share, then Copy link.</span>
        </label>
        <label className="text-sm font-medium text-slate-800">
          Google&rsquo;s live rating card <span className="font-normal text-slate-500">(optional)</span>
          <textarea name="mapEmbed" defaultValue={settings?.mapEmbedUrl} rows={3} autoComplete="off" placeholder='<iframe src="https://www.google.com/maps/embed?pb=...' className={input} />
          <span className="mt-1 block font-normal text-slate-600">
            On a computer, press Share, then Embed a map, then Copy HTML, and paste it here. Google shows your name, stars and number of reviews, and keeps them current.
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-6 text-slate-800">
          <input type="checkbox" name="ownProfile" defaultChecked={Boolean(settings?.reviewsUrl || settings?.mapEmbedUrl)} className={box} />
          This is my own Google profile, and the reviews on it are about me or my team.
        </label>
      </fieldset>

      <fieldset className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <legend className="sr-only">Monthly payment estimate</legend>
        <h2 className="text-lg font-semibold">Monthly payment estimate</h2>
        <label className="flex items-start gap-3 text-sm leading-6 text-slate-800">
          <input type="checkbox" name="paymentEstimate" defaultChecked={settings?.paymentEstimate === true} className={box} />
          Show buyers what a home in my ZIP code could cost a month, using Freddie Mac&rsquo;s national average.
        </label>
        <p className="text-sm leading-6 text-slate-600">
          Ask your company&rsquo;s compliance team first. It shows a payment and an average interest rate, but no APR, and federal ad rules can ask for one on a page with your name.
        </p>
      </fieldset>

      {watchers ? (
        <fieldset className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <legend className="sr-only">Watch my neighborhood</legend>
          <h2 className="text-lg font-semibold">Watch my neighborhood</h2>
          <label className="flex items-start gap-3 text-sm leading-6 text-slate-800">
            <input type="checkbox" name="nameOnAlerts" defaultChecked={!settings?.hideFromAlerts} className={box} />
            Put my name, company, NMLS ID and phone on the monthly email about my ZIP code.
          </label>
          <p className="text-sm leading-6 text-slate-600">
            Buyers and homeowners sign up on your ZIP code page. The email shows home prices, and the payment example only if you turned it on above.
            {watchers.filter(({ count }) => count > 0).map(({ zip, count }) => ` ${count === 1 ? "1 person watches" : `${count} people watch`} ${zip}.`).join("")}
          </p>
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={state === "busy"} className="min-h-11 rounded-full bg-violet-700 px-6 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
          {state === "busy" ? "Saving…" : "Save"}
        </button>
        {state === "saved" ? <p role="status" className="text-sm font-semibold text-emerald-800">Saved. Your page is up to date.</p> : null}
        {error ? <p role="alert" className="text-sm font-semibold text-rose-800">{error}</p> : null}
      </div>
    </form>
  );
}
