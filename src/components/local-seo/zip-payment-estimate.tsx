"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import { formatUsd } from "@/lib/format";
import { DEFAULT_INSURANCE_RATE_PCT, DEFAULT_PMI_RATE_PCT, PMI_DOWN_PAYMENT_THRESHOLD_PCT, paymentBreakdown } from "@/lib/home-calc";
import type { Lang } from "@/lib/lang";
import { track } from "@/lib/track";
import type { ZipPaymentScenario } from "@/lib/zip-payment-scenario";

const FIELD = "mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-400";
const LINK = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";
const DOWN_CHOICES = [3, 5, 10, 15, 20, 25] as const;
const DATE = { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" } as const;
const PMMS = "https://www.freddiemac.com/pmms";

/**
 * A monthly payment estimate for a typical home in one ZIP code, at Freddie Mac's weekly national
 * average. The average can't be edited or renamed: it is a published figure, not a rate anyone offers.
 * All the terms of the example (price, down payment, loan, number of payments, the average and what
 * it leaves out) stay in one full-size paragraph next to the payment.
 *
 * The Spanish says exactly what the English says, disclosures included: an ad in Spanish may not leave
 * its loan terms in English (Regulation Z, 12 CFR 1026.24(h)).
 *
 * The wording is compliance text: change it only with the owner's approval.
 */
export function ZipPaymentEstimate({ scenario, lang = "en" }: { scenario: ZipPaymentScenario; lang?: Lang }) {
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const week = new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", DATE).format(new Date(scenario.rates.date));
  const id = useId();
  const { zip, place, rates, taxRatePct, conformingLimit } = scenario;
  const [priceText, setPriceText] = useState(scenario.homePrice.toLocaleString("en-US"));
  const [downPct, setDownPct] = useState<number>(10);
  const [term, setTerm] = useState<15 | 30>(30);
  const [touched, setTouched] = useState(false);

  const price = Math.min(20_000_000, Number(priceText.replace(/[^0-9]/g, "")) || 0);
  const averageRate = term === 30 ? rates.rate30 : rates.rate15;
  const pay = paymentBreakdown(
    { homePrice: price, downPayment: (price * downPct) / 100, annualRatePct: averageRate, termYears: term },
    { taxRatePct, insuranceRatePct: DEFAULT_INSURANCE_RATE_PCT, pmiRatePct: DEFAULT_PMI_RATE_PCT },
  );
  const lines: Array<[string, number]> = [
    [say("Principal and interest", "Capital e intereses"), pay.principalAndInterest],
    [say("Property tax", "Impuesto a la propiedad"), pay.propertyTax],
    [say("Home insurance", "Seguro de la casa"), pay.insurance],
    ...(pay.pmi > 0 ? ([[say("Mortgage insurance", "Seguro hipotecario"), pay.pmi]] as Array<[string, number]>) : []),
  ];
  const total = lines.reduce((sum, [, amount]) => sum + Math.round(amount), 0);
  const overLimit = conformingLimit !== null && pay.loanAmount > conformingLimit.amount;

  const change = (apply: () => void) => {
    apply();
    if (!touched) {
      setTouched(true);
      track("zip_payment_estimate_used", { zip });
    }
  };

  return (
    <section aria-labelledby={`${id}-heading`} className="mx-auto max-w-6xl px-6 py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Local payment estimate", "Estimado de pago local")}</p>
      <h2 id={`${id}-heading`} className="mt-2 text-3xl font-semibold text-slate-900">
        {say(`What a home in ${place} could cost a month`, `Cuánto podría costar al mes una casa en ${place}`)}
      </h2>
      <p className="mt-3 max-w-3xl leading-7 text-slate-700">
        {say(
          `This starts at the median home value in ${zip}, ${formatUsd(scenario.homePrice)} (Census, 2019-2023). Change it to the price you have in mind.`,
          `Empieza con el valor mediano de las casas en ${zip}, ${formatUsd(scenario.homePrice)} (Censo, 2019-2023). Cámbielo por el precio que tiene en mente.`,
        )}
      </p>

      <div className="mt-6 grid gap-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:grid-cols-[20rem_1fr]">
        <div className="grid content-start gap-4">
          <div>
            <label htmlFor={`${id}-price`} className="block text-sm font-semibold text-slate-800">
              {say("Home price ($)", "Precio de la casa ($)")}
            </label>
            <input id={`${id}-price`} inputMode="numeric" autoComplete="off" value={priceText} onChange={(e) => change(() => setPriceText(e.target.value))} className={FIELD} />
          </div>
          <div>
            <label htmlFor={`${id}-down`} className="block text-sm font-semibold text-slate-800">
              {say("Down payment", "Pago inicial")}
            </label>
            <select id={`${id}-down`} value={downPct} onChange={(e) => change(() => setDownPct(Number(e.target.value)))} className={FIELD}>
              {DOWN_CHOICES.map((pct) => (
                <option key={pct} value={pct}>
                  {pct}% ({formatUsd((price * pct) / 100)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-term`} className="block text-sm font-semibold text-slate-800">
              {say("Loan length", "Plazo del préstamo")}
            </label>
            <select id={`${id}-term`} value={term} onChange={(e) => change(() => setTerm(e.target.value === "15" ? 15 : 30))} className={FIELD}>
              <option value={30}>{say("30 years, fixed rate", "30 años, tasa fija")}</option>
              <option value={15}>{say("15 years, fixed rate", "15 años, tasa fija")}</option>
            </select>
          </div>
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-700" aria-live="polite">
            {say("Estimated monthly payment", "Pago mensual estimado")}
            <span className="mt-1 block text-4xl font-bold tabular-nums text-[#13254a]">{formatUsd(total)}</span>
          </p>
          <dl className="mt-4 divide-y divide-slate-100 border-y border-slate-100">
            {lines.map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-4 py-2 text-sm">
                <dt className="text-slate-700">{label}</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{formatUsd(Math.round(amount))}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 leading-7 text-slate-800">
            {say(
              `Based on a ${formatUsd(price)} home, ${formatUsd(price - pay.loanAmount)} down (${downPct}%), a ${formatUsd(pay.loanAmount)} loan and ${term * 12} equal monthly payments of principal and interest at ${averageRate.toFixed(2)}%, the national average interest rate for ${term}-year fixed-rate loans in`,
              `Con base en una casa de ${formatUsd(price)}, ${formatUsd(price - pay.loanAmount)} de pago inicial (${downPct}%), un préstamo de ${formatUsd(pay.loanAmount)} y ${term * 12} pagos mensuales iguales de capital e intereses al ${averageRate.toFixed(2)}%, el promedio nacional de la tasa de interés para préstamos de tasa fija a ${term} años en la`,
            )}{" "}
            <a href={PMMS} target="_blank" rel="noopener noreferrer" className={LINK}>
              {say("Freddie Mac’s survey", "encuesta de Freddie Mac")}
            </a>{" "}
            {say(
              `of ${week}. That average is not an APR. An APR adds lender fees and is usually higher.`,
              `del ${week}. Ese promedio no es una tasa de porcentaje anual (APR). La APR incluye los cargos del prestamista y normalmente es más alta.`,
            )}
          </p>
          {overLimit ? (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-950 ring-1 ring-amber-200">
              {say(
                `This loan is above the ${conformingLimit.year} conforming limit of ${formatUsd(conformingLimit.amount)} for this county. The average covers loans up to that limit, so it may not fit a loan this size.`,
                `Este préstamo pasa del límite conforme de ${conformingLimit.year} para este condado, que es ${formatUsd(conformingLimit.amount)}. El promedio cubre préstamos hasta ese límite, así que puede no aplicar a un préstamo de este tamaño.`,
              )}
            </p>
          ) : null}
          <p className="mt-3 text-sm leading-6 text-slate-700">
            {say(
              "An estimate from YPN USA using public figures. It is not a loan offer, a rate quote or a loan estimate, and no lender or loan officer is offering these terms. Your rate, APR and payment depend on your credit, the home, the loan and the lender.",
              "Es un estimado de YPN USA con cifras públicas. No es una oferta de préstamo, una cotización de tasa ni una estimación de préstamo oficial, y ningún prestamista ni oficial de préstamos ofrece estas condiciones. Su tasa, su APR y su pago dependen de su crédito, la casa, el préstamo y el prestamista.",
            )}
          </p>
          <Link
            href={borrowerIntakeHref(zip, undefined, undefined, lang)}
            className="mt-5 inline-flex min-h-[48px] items-center rounded-full bg-amber-400 px-6 py-3 font-semibold text-[#09081b] hover:brightness-105"
          >
            {say("Get real numbers from a loan officer", "Pedir números reales a un oficial de préstamos")}
          </Link>
          <p className="mt-4 text-xs leading-relaxed text-slate-600">
            {say(
              `${scenario.taxNote} Home insurance uses an example of ${DEFAULT_INSURANCE_RATE_PCT}% a year.`,
              `El impuesto a la propiedad usa ${taxRatePct}% del precio al año, un total común para una casa recién comprada en California. El seguro de la casa usa un ejemplo de ${DEFAULT_INSURANCE_RATE_PCT}% al año.`,
            )}
            {downPct < PMI_DOWN_PAYMENT_THRESHOLD_PCT
              ? say(
                  ` Mortgage insurance uses an example of ${DEFAULT_PMI_RATE_PCT}% of the loan a year, often required with less than 20% down.`,
                  ` El seguro hipotecario usa un ejemplo de ${DEFAULT_PMI_RATE_PCT}% del préstamo al año y muchas veces se exige con menos de 20% de pago inicial.`,
                )
              : ""}{" "}
            {say("HOA dues are not included. Taxes and insurance can go up.", "Las cuotas de HOA no están incluidas. Los impuestos y el seguro pueden subir.")}
          </p>
          <CalculatorDisclaimer lang={lang} />
        </div>
      </div>
    </section>
  );
}
