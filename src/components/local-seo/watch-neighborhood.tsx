"use client";

import { useId, useState, type FormEvent } from "react";
import type { Lang } from "@/lib/lang";
import { watchWording } from "@/lib/neighborhood-wording";
import { track } from "@/lib/track";

const FIELD = "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";

/** Sign-up for the monthly email about one ZIP code. The page renders it only while the emails are switched on. */
export function WatchNeighborhood({ zip, lang = "en" }: { zip: string; lang?: Lang }) {
  const id = useId();
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const failed = say("That didn't go through. Please try again.", "No se pudo enviar. Intente de nuevo.");
    setState("busy");
    setError("");
    try {
      const response = await fetch("/api/neighborhood-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), homeValue: form.get("homeValue"), zip, lang }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error || failed);
        setState("idle");
        return;
      }
      setState("sent");
      track("neighborhood_watch_asked", { zip });
    } catch {
      setError(failed);
      setState("idle");
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="mx-auto max-w-6xl px-6 py-14">
      <div className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Free monthly email", "Correo mensual gratis")}</p>
          <h2 id={`${id}-heading`} className="mt-2 text-3xl font-semibold text-slate-900">{say("Watch my neighborhood", "Noticias de mi vecindario")}</h2>
          <p className="mt-3 leading-7 text-slate-700">
            {say(
              `Once a month, see how home prices and mortgage rates moved around ${zip}.`,
              `Una vez al mes, vea cómo cambiaron los precios de las casas y las tasas hipotecarias cerca de ${zip}.`,
            )}
          </p>
        </div>
        {state === "sent" ? (
          <p role="status" className="self-center rounded-2xl bg-emerald-50 p-5 leading-7 text-emerald-950 ring-1 ring-emerald-200">
            {say(
              "Check your email and press the button in it to start. Already signed up? Then you're all set.",
              "Revise su correo y presione el botón que trae para empezar. ¿Ya se había inscrito? Entonces ya está listo.",
            )}
          </p>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-800">
                {say("Email", "Correo electrónico")}
                <input name="email" type="email" required maxLength={120} autoComplete="email" className={FIELD} />
              </label>
              <label className="text-sm font-semibold text-slate-800">
                {say("Home price ($)", "Precio de la casa ($)")} <span className="font-normal text-slate-600">{say("optional", "opcional")}</span>
                <input name="homeValue" inputMode="numeric" autoComplete="off" maxLength={14} className={FIELD} />
              </label>
            </div>
            <button type="submit" disabled={state === "busy"} className="min-h-[48px] justify-self-start rounded-full bg-violet-700 px-6 py-3 font-semibold text-white hover:bg-violet-800 disabled:opacity-60">
              {state === "busy" ? say("Sending…", "Enviando…") : say(`Watch ${zip}`, `Seguir ${zip}`)}
            </button>
            {error ? <p role="alert" className="text-sm font-semibold text-rose-800">{error}</p> : null}
            <p className="text-sm leading-6 text-slate-600">{watchWording(lang, zip)}</p>
          </form>
        )}
      </div>
    </section>
  );
}
