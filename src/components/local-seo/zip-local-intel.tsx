import Link from "next/link";
import { CALHFA_PROGRAMS, PROPERTY_TAX_CONTEXT, type ZipLocalIntel } from "@/content/zip-local-intel";
import { condado, SPANISH_ZIPS } from "@/content/borrower-zip-pages-es";
import type { Lang } from "@/lib/lang";
import { faqJsonLd, jsonLdScript } from "@/lib/seo";
import type { ZipDistance } from "@/lib/geo/zip-geo";
import { ZIP_DEMAND_VINTAGE } from "@/lib/geo/zip-demand-data.generated";
import { DEMAND_ESTIMATE_LABEL, DEMAND_SOURCE } from "@/lib/zip-demand";

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
const EXT = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";

/**
 * Local mortgage context, FAQs (with matching FAQPage JSON-LD) and links to nearby indexable ZIP
 * code pages. Shown only on ZIP code pages that pass the indexation gate.
 */
export function ZipLocalIntelSection({
  intel,
  neighbors,
  faqs = intel.faqs,
  faqHeading,
  lang = "en",
}: {
  intel: ZipLocalIntel;
  neighbors: ZipDistance[];
  /** The page's full FAQ list, when it adds its own (there must be one FAQPage block per page). */
  faqs?: ReadonlyArray<{ q: string; a: string }>;
  faqHeading?: string;
  lang?: Lang;
}) {
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  // A Spanish page links to its neighbors' Spanish pages, where there is one.
  const nearbyHref = (near: string) => (lang === "es" && SPANISH_ZIPS.includes(near) ? `/es/zip/${near}` : `/zip/${near}`);
  const { zip, city, county, demand, limits: LOAN_LIMITS } = intel;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faqs)) }} />

      <section aria-labelledby="zip-intel-heading" className="mx-auto max-w-6xl px-6 pb-16">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Local mortgage facts", "Datos hipotecarios locales")}</p>
        <h2 id="zip-intel-heading" className="mt-2 text-3xl font-semibold">
          {say(`Buying or refinancing in ${city} ${zip}`, `Comprar o refinanciar en ${city} ${zip}`)}
        </h2>

        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {county ? (
            <>
              <article className="rounded-2xl border border-slate-200 p-5">
                <h3 className="font-semibold">{say(`${LOAN_LIMITS.year} loan limits, ${county}`, `Límites de préstamo ${LOAN_LIMITS.year}, ${condado(county)}`)}</h3>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">{say("Conforming, one-unit", "Conforme, una unidad")}</dt>
                    <dd className="font-semibold">{usd(LOAN_LIMITS.conformingOneUnit)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">{say("FHA, one-unit", "FHA, una unidad")}</dt>
                    <dd className="font-semibold">{usd(LOAN_LIMITS.fhaFloorOneUnit)}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs leading-5 text-slate-600">
                  {say("Sources:", "Fuentes:")}{" "}
                  <a href={LOAN_LIMITS.conformingSource.url} target="_blank" rel="noopener noreferrer" className={EXT}>
                    FHFA
                  </a>{" "}
                  {say("and", "y")}{" "}
                  <a href={LOAN_LIMITS.fhaSource.url} target="_blank" rel="noopener noreferrer" className={EXT}>
                    HUD
                  </a>
                  {say(". Limits are higher for two- to four-unit homes and change each year.", ". Son más altos para propiedades de dos a cuatro unidades y cambian cada año.")}{" "}
                  <Link href="/mortgage-loans/loan-limits" className={EXT}>
                    {say("See loan limits for every county", "Ver los límites de todos los condados (en inglés)")}
                  </Link>
                  .
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 p-5">
                <h3 className="font-semibold">{say(`Property tax in ${county}`, `Impuesto a la propiedad en el ${condado(county)}`)}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-700">
                  {say(
                    `California’s base rate is ${PROPERTY_TAX_CONTEXT.baseRatePct}% of assessed value. With local bonds and assessments, a newly purchased home often totals about ${PROPERTY_TAX_CONTEXT.typicalLowPct}% to ${PROPERTY_TAX_CONTEXT.typicalHighPct}% of the purchase price a year.`,
                    `La tasa base en California es ${PROPERTY_TAX_CONTEXT.baseRatePct}% del valor fiscal. Con los bonos y cargos locales, una casa recién comprada muchas veces paga en total entre ${PROPERTY_TAX_CONTEXT.typicalLowPct}% y ${PROPERTY_TAX_CONTEXT.typicalHighPct}% del precio de compra al año.`,
                  )}
                </p>
                <p className="mt-3 text-xs leading-5 text-slate-600">{say("An estimate, not a tax quote. The exact bill depends on the parcel.", "Es un estimado, no una factura. La cantidad exacta depende de la propiedad.")}</p>
              </article>
              <article className="rounded-2xl border border-slate-200 p-5">
                <h3 className="font-semibold">{say("Down payment help in California", "Ayuda para el pago inicial en California")}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-700">
                  {say("Eligible buyers can look at the", "Los compradores elegibles pueden ver el")}{" "}
                  <a href={CALHFA_PROGRAMS.myHome.url} target="_blank" rel="noopener noreferrer" className={EXT}>
                    {say("CalHFA MyHome Assistance Program", "programa MyHome Assistance de CalHFA")}
                  </a>{" "}
                  {say("and the", "y el préstamo")}{" "}
                  <a href={CALHFA_PROGRAMS.dreamForAll.url} target="_blank" rel="noopener noreferrer" className={EXT}>
                    {say("Dream For All Shared Appreciation Loan", "Dream For All")}
                  </a>
                  .
                </p>
                <p className="mt-3 text-xs leading-5 text-slate-600">{say("Eligibility rules apply, funding is limited and terms change. Check CalHFA for what is open now.", "Hay reglas de elegibilidad, los fondos son limitados y las condiciones cambian. Revise en CalHFA qué está abierto ahora.")}</p>
              </article>
            </>
          ) : null}
          <article className="rounded-2xl border border-slate-200 p-5">
            <h3 className="font-semibold">{say(`Estimated 60-day activity in ${zip}`, `Actividad estimada en 60 días en ${zip}`)}</h3>
            {demand.basis === "census_acs" ? (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {(
                  [
                    [say("Buyers", "Compran"), demand.buyers],
                    [say("Sellers", "Venden"), demand.sellers],
                    [say("Renters in", "Rentan"), demand.movers_in],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-50 px-2 py-3">
                    <dt className="text-xs uppercase tracking-wide text-slate-600">{label}</dt>
                    <dd className="mt-1 text-xl font-semibold">~{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-sm text-slate-700">{say("The Census has no residential data for this ZIP code.", "El Censo no tiene datos residenciales de este código postal.")}</p>
            )}
            <p className="mt-3 text-xs leading-5 text-slate-600">
              {say(
                `${DEMAND_ESTIMATE_LABEL} Households over ${demand.window_days} days. Sellers are assumed equal to buyers. Source: ${DEMAND_SOURCE}.`,
                `Estimado ilustrativo del mercado con datos de encuesta de la Oficina del Censo. No es un conteo de clientes, un pronóstico ni una garantía. Hogares en ${demand.window_days} días. Se supone que venden tantos como compran. Fuente: Oficina del Censo de EE. UU., Encuesta sobre la Comunidad Estadounidense, estimados de 5 años ${ZIP_DEMAND_VINTAGE}; análisis de YPN USA.`,
              )}
            </p>
          </article>
        </div>
      </section>

      <section aria-labelledby="zip-faq-heading" className="mx-auto max-w-4xl px-6 pb-16">
        <h2 id="zip-faq-heading" className="text-2xl font-semibold">
          {faqHeading ?? `Common questions about ZIP code ${zip}`}
        </h2>
        <div className="mt-6 space-y-3">
          {faqs.map((item) => (
            <details key={item.q} className="rounded-2xl border border-slate-200 p-5">
              <summary className="cursor-pointer font-semibold">{item.q}</summary>
              <p className="mt-3 text-sm leading-6 text-slate-700">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {neighbors.length > 0 ? (
        <section aria-labelledby="zip-nearby-heading" className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-12">
            <h2 id="zip-nearby-heading" className="text-2xl font-semibold">
              {say("Nearby ZIP codes", "Códigos postales cercanos")}
            </h2>
            <ul className="mt-6 flex flex-wrap gap-3">
              {neighbors.map((n) => (
                <li key={n.zip}>
                  <Link href={nearbyHref(n.zip)} className="inline-flex min-h-[44px] items-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900 ring-1 ring-slate-200 hover:ring-violet-300">
                    {n.city} {n.zip}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
