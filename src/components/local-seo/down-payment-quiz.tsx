"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { CALHFA_LIMITS_SOURCE, DREAM_FOR_ALL, HOME_LIMITS_SOURCE, type HelpArea, type HelpProgram } from "@/content/down-payment-help";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import { sortPrograms, type HelpResult, type QuizAnswers } from "@/lib/down-payment-quiz";
import { formatUsd } from "@/lib/format";
import type { Lang } from "@/lib/lang";
import { track } from "@/lib/track";

const FIELD = "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";
const LINK = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";
const day = (value: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
/** What a program does, in the page's language. */
const about = (program: HelpProgram, lang: Lang) => (lang === "es" ? program.aboutEs : program.about);

function reason({ program, fit, limitUsd }: HelpResult, area: HelpArea, people: number, lang: Lang): string {
  const limit = limitUsd === null ? "" : formatUsd(limitUsd);
  if (lang === "es") {
    if (fit === "first_time_only") return "Es para quien compra su primera casa: normalmente, no haber sido dueño de una casa en los últimos tres años.";
    if (fit === "check_limit") return "Tiene sus propios límites de ingreso por condado. Pregunte, o revíselos en su sitio.";
    const cual = `límite del condado de ${area.county.replace(/ County$/, "")}, ${limit}${program.incomeTest === "calhfa" ? "" : ` para ${people === 8 ? "8 o más" : people} ${people === 1 ? "persona" : "personas"}`}`;
    return fit === "within_limit" ? `Su ingreso no pasa del ${cual}.` : `Su ingreso pasa del ${cual}.`;
  }
  if (fit === "first_time_only") return "For first-time buyers: usually no home owned in the last three years.";
  if (fit === "check_limit") return "It has its own income limits by county. Ask, or check them on its site.";
  const whose = program.incomeTest === "calhfa" ? `${area.county} limit of ${limit}` : `${area.county} limit of ${limit} for ${people === 8 ? "8 or more" : people} ${people === 1 ? "person" : "people"}`;
  return fit === "within_limit" ? `Your income is within the ${whose}.` : `Your income is above the ${whose}.`;
}

/**
 * Three questions about down payment help for one ZIP code, answered in the browser. Nothing is saved
 * or sent. The wording stays at "worth asking about": it compares published limits and never says a
 * buyer qualifies.
 */
export function DownPaymentQuiz({ area, lang = "en" }: { area: HelpArea; lang?: Lang }) {
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const id = useId();
  const [people, setPeople] = useState(2);
  const [income, setIncome] = useState("");
  const [owned, setOwned] = useState<"yes" | "no" | "">("");
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<QuizAnswers | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const yearlyIncomeUsd = Number(income.replace(/[^0-9.]/g, ""));
    if (!income.trim() || !Number.isFinite(yearlyIncomeUsd) || yearlyIncomeUsd <= 0) return setError(say("Enter your household's income for a year, before tax.", "Escriba el ingreso de su hogar en un año, antes de impuestos."));
    if (yearlyIncomeUsd < 5_000) return setError(say("That looks like a monthly amount. Enter the income for a whole year.", "Parece una cantidad mensual. Escriba el ingreso de todo un año."));
    if (!owned) return setError(say("Choose yes or no for the last question.", "Elija sí o no en la última pregunta."));
    setError("");
    setAnswers({ householdSize: people, yearlyIncomeUsd, ownedHomeRecently: owned === "yes" });
    // The answers themselves never leave the page.
    track("down_payment_quiz_done", { zip: area.zip });
    requestAnimationFrame(() => resultsRef.current?.focus());
  }

  const sorted = answers ? sortPrograms(area, answers) : null;

  return (
    <section aria-labelledby={`${id}-heading`} className="border-y border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Down payment help", "Ayuda para el pago inicial")}</p>
        <h2 id={`${id}-heading`} className="mt-2 text-3xl font-semibold text-slate-900">
          {say("Could a local program help with your down payment?", "¿Algún programa local le podría ayudar con el pago inicial?")}
        </h2>
        <p className="mt-3 max-w-3xl leading-7 text-slate-700">
          {say(
            `Three questions, checked against the ${area.county} income limits. Your answers stay on this page: they are not saved or sent to anyone.`,
            `Tres preguntas, comparadas con los límites de ingreso del condado de ${area.county.replace(/ County$/, "")}. Sus respuestas se quedan en esta página: no se guardan ni se mandan a nadie.`,
          )}
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_1fr]">
          <form onSubmit={submit} noValidate className="grid content-start gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div>
              <label htmlFor={`${id}-people`} className="block text-sm font-semibold text-slate-800">
                {say("How many people will live in the home?", "¿Cuántas personas van a vivir en la casa?")}
              </label>
              <select id={`${id}-people`} value={people} onChange={(e) => setPeople(Number(e.target.value))} className={FIELD}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n === 8 ? say("8 or more", "8 o más") : n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-income`} className="block text-sm font-semibold text-slate-800">
                {say("Household income for a year, before tax ($)", "Ingreso del hogar en un año, antes de impuestos ($)")}
              </label>
              <input id={`${id}-income`} inputMode="numeric" autoComplete="off" value={income} onChange={(e) => setIncome(e.target.value)} className={FIELD} placeholder="65,000" aria-describedby={`${id}-error`} />
            </div>
            <fieldset>
              <legend className="text-sm font-semibold text-slate-800">{say("Has anyone buying owned a home in the last three years?", "¿Alguien de los que compran ha sido dueño de una casa en los últimos tres años?")}</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["no", "yes"] as const).map((value) => (
                  <label
                    key={value}
                    className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-violet-400 ${
                      owned === value ? "border-violet-600 bg-violet-50 text-violet-900" : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    <input type="radio" name={`${id}-owned`} checked={owned === value} onChange={() => setOwned(value)} className="sr-only" />
                    {value === "no" ? "No" : say("Yes", "Sí")}
                  </label>
                ))}
              </div>
            </fieldset>
            <button type="submit" className="min-h-[48px] rounded-full bg-violet-700 px-6 py-3 font-semibold text-white hover:bg-violet-800">
              {say("Check local programs", "Ver programas locales")}
            </button>
            <p id={`${id}-error`} role="alert" className="text-sm text-rose-800">
              {error}
            </p>
          </form>

          <div ref={resultsRef} tabIndex={-1} className="outline-none" aria-live="polite">
            {sorted && answers ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <h3 className="text-xl font-semibold text-slate-900">
                  {sorted.ask.length === 0
                    ? say("None of the programs we list match these answers", "Ninguno de los programas de esta lista coincide con estas respuestas")
                    : say(
                        `${sorted.ask.length} ${sorted.ask.length === 1 ? "program is" : "programs are"} worth asking about`,
                        sorted.ask.length === 1 ? "Vale la pena preguntar por 1 programa" : `Vale la pena preguntar por ${sorted.ask.length} programas`,
                      )}
                </h3>
                {sorted.ask.length === 0 ? (
                  <p className="mt-2 leading-7 text-slate-700">
                    {say(
                      "A loan officer can tell you about low down payment loans that don’t depend on these limits.",
                      "Un oficial de préstamos le puede explicar préstamos con pago inicial bajo que no dependen de estos límites.",
                    )}
                  </p>
                ) : null}
                <ProgramList results={sorted.ask} area={area} people={answers.householdSize} lang={lang} />
                {sorted.unlikely.length > 0 ? (
                  <>
                    <h4 className="mt-6 text-sm font-semibold text-slate-800">{say("Less likely to fit", "Menos probable que apliquen")}</h4>
                    <ul className="mt-2 space-y-1 text-sm leading-6 text-slate-700">
                      {sorted.unlikely.map((r) => (
                        <li key={r.program.id}>
                          <a href={r.program.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                            {r.program.name}
                          </a>
                          : {reason(r, area, answers.householdSize, lang)}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <Link
                  href={borrowerIntakeHref(area.zip, undefined, "dpa", lang)}
                  className="mt-6 inline-flex min-h-[48px] items-center rounded-full bg-amber-400 px-6 py-3 font-semibold text-[#09081b] hover:brightness-105"
                >
                  {say("Ask a loan officer about these", "Preguntar a un oficial de préstamos")}
                </Link>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {area.programs.map((program) => (
                  <article key={program.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h3 className="font-semibold text-slate-900">{program.name}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{about(program, lang)}</p>
                  </article>
                ))}
              </div>
            )}
            <p className="mt-4 text-sm leading-6 text-slate-700">
              {say(DREAM_FOR_ALL.note, DREAM_FOR_ALL.noteEs)}{" "}
              <a href={DREAM_FOR_ALL.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                {say("CalHFA posts new rounds here", "CalHFA anuncia aquí las nuevas rondas (en inglés)")}
              </a>
              .
            </p>
            <p className="mt-3 text-xs leading-5 text-slate-600">
              {say(
                "This compares your answers with published income limits. It is not an application, an approval or a decision about whether you qualify. Each program has more rules and counts income its own way, money runs out during the year, and terms change. Limits:",
                "Esto compara sus respuestas con límites de ingreso publicados. No es una solicitud, una aprobación ni una decisión sobre si usted califica. Cada programa tiene más reglas y cuenta el ingreso a su manera, los fondos se acaban durante el año y las condiciones cambian. Límites:",
              )}{" "}
              <a href={HOME_LIMITS_SOURCE.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                {say(HOME_LIMITS_SOURCE.name, HOME_LIMITS_SOURCE.nameEs)}
              </a>
              {say(`, effective ${HOME_LIMITS_SOURCE.effective}, and`, `, vigentes desde el ${HOME_LIMITS_SOURCE.effectiveEs}, y`)}{" "}
              <a href={CALHFA_LIMITS_SOURCE.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                {say(CALHFA_LIMITS_SOURCE.name, CALHFA_LIMITS_SOURCE.nameEs)}
              </a>
              {say(
                `, effective ${CALHFA_LIMITS_SOURCE.effective}. YPN USA is marketing technology, not a lender, and does not run these programs.`,
                `, vigentes desde el ${CALHFA_LIMITS_SOURCE.effectiveEs}. YPN USA es tecnología de mercadeo, no un prestamista, y no administra estos programas.`,
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProgramList({ results, area, people, lang }: { results: HelpResult[]; area: HelpArea; people: number; lang: Lang }) {
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  return (
    <ul className="mt-4 divide-y divide-slate-100">
      {results.map((r) => (
        <li key={r.program.id} className="py-4 first:pt-0">
          <p className="font-semibold text-slate-900">{r.program.name}</p>
          <p className="mt-1 text-sm leading-6 text-slate-700">{about(r.program, lang)}</p>
          <p className="mt-1 text-sm leading-6 text-slate-900">
            {reason(r, area, people, lang)}{" "}
            <a href={r.program.url} target="_blank" rel="noopener noreferrer" className={LINK}>
              {say("Official page", "Página oficial (en inglés)")}
            </a>{" "}
            <span className="text-slate-600">{say(`(read ${day(r.program.checkedOn, lang)})`, `(leída el ${day(r.program.checkedOn, lang)})`)}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
