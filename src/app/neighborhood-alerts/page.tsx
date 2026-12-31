import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { answerWatch, watchFromLink } from "@/lib/neighborhood-alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Your monthly neighborhood email", robots: { index: false, follow: false } };

/** Pressing a button is the answer. Opening the link changes nothing, because mail scanners open links too. */
async function answer(formData: FormData) {
  "use server";
  const id = String(formData.get("w") ?? "");
  const token = String(formData.get("t") ?? "");
  const choice = formData.get("choice") === "yes" ? "yes" : "stop";
  const watch = watchFromLink(id, token);
  if (!watch) redirect("/neighborhood-alerts");
  let saved = true;
  try {
    answerWatch(watch.id, choice);
  } catch {
    saved = false;
  }
  redirect(`/neighborhood-alerts?${new URLSearchParams({ w: id, t: token, ...(saved ? { done: choice } : { retry: "1" }) })}`);
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function NeighborhoodAlertsPage({ searchParams }: Props) {
  const { w, t, done, retry } = await searchParams;
  const watch = watchFromLink(w, t);
  const say = (en: string, es: string) => (watch?.lang === "es" ? es : en);
  const button = "inline-flex min-h-11 items-center justify-center rounded-full px-6 text-base font-semibold";
  return (
    <div lang={watch?.lang ?? "en"} className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          {!watch ? (
            <>
              <h1 className="text-2xl font-semibold">That link didn&rsquo;t work</h1>
              <p className="mt-3 text-slate-700">Open it again from the email, or write to support@ypnus.com and we&rsquo;ll sort it out.</p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-semibold">
                {watch.status === "active"
                  ? say(`You're watching ${watch.zipCode}`, `Usted recibe noticias de ${watch.zipCode}`)
                  : watch.status === "stopped"
                    ? say("You won't get any more of these emails", "No recibirá más de estos correos")
                    : say(`Get one email a month about ${watch.zipCode}?`, `¿Recibir un correo al mes sobre ${watch.zipCode}?`)}
              </h1>
              {retry ? (
                <p role="alert" className="mt-3 text-rose-800">
                  {say("We couldn't save that just now, so nothing changed. Please press the button again in a minute.", "No pudimos guardarlo en este momento, así que nada cambió. Presione el botón de nuevo en un minuto.")}
                </p>
              ) : null}
              {done && !retry ? <p role="status" className="mt-3 font-semibold text-emerald-800">{say("Saved.", "Guardado.")}</p> : null}
              {watch.status !== "stopped" ? (
                <ul className="mt-4 list-disc space-y-1 pl-5 leading-7 text-slate-700">
                  <li>{say("How home prices moved in your area.", "Cómo cambiaron los precios de las casas en su zona.")}</li>
                  <li>{say("How mortgage rates and an example payment moved.", "Cómo cambiaron las tasas hipotecarias y un ejemplo de pago.")}</li>
                  <li>{say("One email a month. No calls or texts.", "Un correo al mes. Sin llamadas ni mensajes de texto.")}</li>
                  <li>{say("Every email has a link back here, so you can stop at any time.", "Cada correo trae un enlace a esta página para dejar de recibirlos cuando quiera.")}</li>
                </ul>
              ) : (
                <p className="mt-3 text-slate-700">{say("Changed your mind? You can start again below.", "¿Cambió de opinión? Puede empezar de nuevo aquí.")}</p>
              )}
              <form action={answer} className="mt-6 flex flex-wrap gap-3">
                <input type="hidden" name="w" value={String(w)} />
                <input type="hidden" name="t" value={String(t)} />
                {watch.status !== "active" ? (
                  <button type="submit" name="choice" value="yes" className={`${button} bg-violet-700 text-white hover:bg-violet-800`}>{say("Yes, email me monthly", "Sí, envíenme el correo mensual")}</button>
                ) : null}
                {watch.status !== "stopped" ? (
                  <button type="submit" name="choice" value="stop" className={`${button} border border-slate-300 hover:bg-slate-50`}>
                    {watch.status === "active" ? say("Stop these emails", "Dejar de recibir estos correos") : say("No, don't email me", "No, no me escriban")}
                  </button>
                ) : null}
              </form>
            </>
          )}
          <p className="mt-8 text-xs leading-5 text-slate-600">
            {say(
              "YPN USA is a marketing technology platform for loan officers. It is not a lender or broker. Marketing technology only, not a commitment to lend.",
              "YPN USA es una plataforma de tecnología de marketing para oficiales de préstamos. No es prestamista ni corredor. Solo tecnología de marketing: no es un compromiso de préstamo.",
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
