import { ZipOwnerChat } from "@/components/local-seo/zip-owner-chat";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ZipLocalIntelSection } from "@/components/local-seo/zip-local-intel";
import { BorrowerQuickStart, TrackedPhoneLink } from "@/components/local-seo/borrower-quick-start";
import { borrowerProgramSections, type BorrowerZipPageData } from "@/content/borrower-zip-pages";
import { borrowerProgramSectionsEs, condado, SPANISH_ZIPS } from "@/content/borrower-zip-pages-es";
import { zipIntelFaqsEs } from "@/content/zip-local-intel-es";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import { OfficerGoogleReviews } from "@/components/local-seo/officer-google-reviews";
import { ZipOfficerJsonLd } from "@/components/local-seo/zip-officer-section";
import { DownPaymentQuiz } from "@/components/local-seo/down-payment-quiz";
import type { HelpArea } from "@/content/down-payment-help";
import { WatchNeighborhood } from "@/components/local-seo/watch-neighborhood";
import { ZipPaymentEstimate } from "@/components/local-seo/zip-payment-estimate";
import type { ZipPaymentScenario } from "@/lib/zip-payment-scenario";
import type { ZipLocalIntel } from "@/content/zip-local-intel";
import { BUSINESS_ADDRESS, BUSINESS_NAME, BUSINESS_TELEPHONE } from "@/lib/business-profile";
import { FounderLicenseText } from "@/components/founder-disclosure";
import { AUTHOR_NAME, BUSINESS_PHONE_DISPLAY } from "@/lib/author";
import type { ZipDistance } from "@/lib/geo/zip-geo";
import type { Lang } from "@/lib/lang";
import { serializeJsonLd } from "@/lib/local-seo";
import { formatUsPhone, officerPagePath, usPhoneHref, type PublicOfficerPage } from "@/lib/officer-profile";
import { ORGANIZATION_ID } from "@/lib/seo";
import type { LoanProgram } from "@/lib/types";
import { spanishZipUrl, zipCanonicalUrl } from "@/lib/zip-index";
import { officerServiceId } from "@/lib/seo/officer-page-json-ld";

const EXT = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";

/**
 * Borrower landing page for one ZIP code (data in src/content/borrower-zip-pages.ts). Built for the
 * searches home buyers make ("FHA loans Visalia", "mortgage pre-approval Visalia"), with a short
 * first step above the fold that opens the borrower intake tagged with this ZIP code, so the lead
 * routes to the loan officer who holds it.
 *
 * The same page serves /es/zip/<zip>: `page` then comes from borrower-zip-pages-es.ts and `lang` is
 * "es", which switches every line written here.
 *
 * The loan officer card shows the ZIP code's owner (name, NMLS ID, phone) when a paying loan
 * officer holds it, and YPN USA's own licensed contact otherwise.
 */
export function BorrowerZipPage({
  page,
  intel,
  neighbors,
  owner,
  scenario,
  helpArea,
  watchZip,
  lang = "en",
}: {
  page: BorrowerZipPageData;
  intel: ZipLocalIntel;
  neighbors: ZipDistance[];
  owner: PublicOfficerPage | null;
  scenario: ZipPaymentScenario | null;
  helpArea: HelpArea | null;
  watchZip: string | null;
  lang?: Lang;
}) {
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  const { zip, city, stateCode, county } = page;
  const canonical = lang === "es" ? spanishZipUrl(zip) : zipCanonicalUrl(zip);
  const englishPrograms = borrowerProgramSections(page);
  const programs = lang === "es" ? borrowerProgramSectionsEs(page, englishPrograms) : englishPrograms;
  const faqs = [...page.faqs, ...(lang === "es" ? zipIntelFaqsEs(intel, owner) : intel.faqs)];
  const intake = (program?: LoanProgram) => borrowerIntakeHref(zip, program, undefined, lang);
  const contactPhone = owner ? usPhoneHref(owner.profile.phone) : BUSINESS_TELEPHONE;
  const contactPhoneDisplay = owner ? formatUsPhone(owner.profile.phone) : BUSINESS_PHONE_DISPLAY;
  const equalHousing = owner?.profile.equalHousing === "lender" ? say("Equal Housing Lender", "Prestamista con igualdad de oportunidades en la vivienda") : say("Equal Housing Opportunity", "Igualdad de oportunidades en la vivienda");
  const title = say(`Home loans in ${city}, ${stateCode} ${zip}`, `Préstamos para casa en ${city}, ${stateCode} ${zip}`);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        inLanguage: say("en-US", "es-US"),
        about: { "@id": `${canonical}#service` },
        mainEntity: { "@id": `${canonical}#service` },
      },
      {
        "@type": "Service",
        "@id": `${canonical}#service`,
        name: say(`Mortgage loan officer matching in ${city}, ${stateCode} ${zip}`, `Conexión con un oficial de préstamos hipotecarios en ${city}, ${stateCode} ${zip}`),
        serviceType: say("Connecting home buyers and homeowners with a licensed mortgage loan officer", "Conectar a compradores y dueños de casa con un oficial de préstamos hipotecarios con licencia"),
        description: say(
          `Borrowers in ${city} ZIP code ${zip} answer a few questions and a licensed loan officer who serves the ZIP code follows up about FHA, VA, conventional, first-time buyer and refinance options.`,
          `En el código postal ${zip} de ${city}, los compradores contestan unas preguntas y un oficial de préstamos con licencia que atiende esa zona les contacta para hablar de préstamos FHA, VA, convencionales, primera casa y refinanciamiento.`,
        ),
        provider: { "@id": owner ? officerServiceId(owner) : `${canonical}#business` },
        areaServed: {
          "@type": "Place",
          name: `${city}, ${stateCode} ${zip}`,
          address: { "@type": "PostalAddress", addressLocality: city, addressRegion: stateCode, postalCode: zip, addressCountry: "US" },
        },
      },
      {
        "@type": "LocalBusiness",
        "@id": `${canonical}#business`,
        name: BUSINESS_NAME,
        url: canonical,
        telephone: BUSINESS_TELEPHONE,
        address: { "@type": "PostalAddress", ...BUSINESS_ADDRESS },
        parentOrganization: { "@id": ORGANIZATION_ID },
        areaServed: [
          { "@type": "City", name: `${city}, ${stateCode}` },
          { "@type": "AdministrativeArea", name: `${county}, ${stateCode}` },
        ],
      },
    ],
  };

  return (
    <div className="min-h-full bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      {owner ? <ZipOfficerJsonLd owner={owner} /> : null}
      <SiteHeader />
      <main id="main-content" lang={lang}>
        <section className="relative isolate overflow-hidden bg-[#09081b] text-white">
          <div className="ypn-aurora pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[1fr_24rem] lg:items-center lg:py-20">
            <div>
              <Breadcrumbs
                items={[{ name: say("Home", "Inicio"), href: "/" }, { name: say("Mortgage loans", "Préstamos hipotecarios"), href: "/mortgage-loans" }, { name: `${city} ${zip}` }]}
                className="mb-6"
              />
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-300">
                {city}, {stateCode} · {say(county, condado(county))}
              </p>
              {SPANISH_ZIPS.includes(zip) ? (
                <Link
                  href={say(`/es/zip/${zip}`, `/zip/${zip}`)}
                  hrefLang={say("es", "en")}
                  lang={say("es", "en")}
                  className="mt-4 inline-flex min-h-11 items-center rounded-full border border-white/40 px-4 text-sm font-semibold text-white hover:bg-white/10"
                >
                  {say("Ver esta página en español", "See this page in English")}
                </Link>
              ) : null}
              <h1 className="mt-4 text-balance text-4xl font-semibold leading-tight lg:text-5xl">{title}</h1>
              <p className="mt-3 text-lg font-semibold text-amber-200">{say("FHA · VA · Conventional · First-time buyers · Pre-approval · Refinance", "FHA · VA · Convencional · Primera casa · Preaprobación · Refinanciar")}</p>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-white/80">{page.intro}</p>
              <p className="mt-5 text-sm text-white/70">
                {say("Prefer to talk?", "¿Prefiere hablar por teléfono?")}{" "}
                <TrackedPhoneLink phone={contactPhone} display={contactPhoneDisplay} zip={zip} className="font-semibold text-white underline underline-offset-2" />
              </p>
            </div>
            <BorrowerQuickStart zip={zip} city={city} lang={lang} />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pt-12">
          <div className="grid gap-6 rounded-3xl border border-slate-200 p-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say(`Your loan officer for ${zip}`, `Su oficial de préstamos para ${zip}`)}</p>
              {owner ? (
                <>
                  <h2 className="mt-2 text-2xl font-semibold">
                    <Link href={officerPagePath(owner.slug)} className="hover:text-violet-800">
                      {owner.profile.fullName}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    NMLS #{owner.profile.nmlsId}
                    {owner.profile.company ? ` · ${owner.profile.company}` : ""}
                    {owner.profile.companyNmlsId ? ` (NMLS #${owner.profile.companyNmlsId})` : ""}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="mt-2 text-2xl font-semibold">{say(`A licensed mortgage loan officer serving ${city}`, `Un oficial de préstamos hipotecarios con licencia que atiende ${city}`)}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {say(`Requests for ${zip} go to the loan officer who serves this ZIP code on YPN USA.`, `Las solicitudes de ${zip} van al oficial de préstamos que atiende este código postal en YPN USA.`)}
                  </p>
                </>
              )}
              <p className="mt-3 text-sm leading-6 text-slate-700">
                {say(
                  `Looking for a mortgage lender in ${city}? YPN USA is not a lender. It connects you with a licensed loan officer, who can explain programs, run a pre-approval and work with lenders on your loan.`,
                  `¿Busca un prestamista hipotecario en ${city}? YPN USA no es un prestamista. Le conecta con un oficial de préstamos con licencia, que puede explicarle los programas, hacer una preaprobación y trabajar con prestamistas en su préstamo. El oficial puede no hablar español y algunos documentos llegan en inglés.`,
                )}
              </p>
            </div>
            <TrackedPhoneLink
              phone={contactPhone}
              display={say(`Call ${contactPhoneDisplay}`, `Llamar al ${contactPhoneDisplay}`)}
              zip={zip}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-slate-950 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800"
            />
          </div>
        </section>

        <OfficerGoogleReviews officer={owner} lang={lang} />

        {scenario ? <ZipPaymentEstimate scenario={scenario} lang={lang} /> : null}

        {helpArea ? <DownPaymentQuiz area={helpArea} lang={lang} /> : null}

        {watchZip ? <WatchNeighborhood zip={watchZip} lang={lang} /> : null}
        <ZipOwnerChat owner={owner} lang={lang} />

        <section aria-labelledby="programs-heading" className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Loan options", "Opciones de préstamo")}</p>
          <h2 id="programs-heading" className="mt-2 text-3xl font-semibold">
            {say(`Mortgage options for ${city} buyers and homeowners`, `Opciones de hipoteca para compradores y dueños de casa en ${city}`)}
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {programs.map((program) => (
              <article key={program.key} id={program.key} className="flex flex-col rounded-2xl border border-slate-200 p-6">
                <h3 className="text-xl font-semibold">{program.heading}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-700">{program.body}</p>
                <p className="mt-3 text-sm leading-6 text-slate-900">{page.programNotes[program.key]}</p>
                <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-sm">
                  <Link href={intake(program.intakeProgram)} className="font-semibold text-violet-700 hover:text-violet-900">
                    {say("Start here →", "Empezar aquí →")}
                  </Link>
                  {program.guideHref ? (
                    <Link href={program.guideHref} className="text-slate-600 underline underline-offset-2 hover:text-slate-900">
                      {program.guideLabel}
                    </Link>
                  ) : null}
                  {program.source ? (
                    <a href={program.source.url} target="_blank" rel="noopener noreferrer" className="text-slate-600 underline underline-offset-2 hover:text-slate-900">
                      {program.source.name} ↗
                    </a>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="local-heading" className="border-y border-slate-200 bg-slate-50">
          <div className="mx-auto max-w-6xl px-6 py-14">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">{say("Local know-how", "Lo que conviene saber aquí")}</p>
            <h2 id="local-heading" className="mt-2 text-3xl font-semibold">
              {say(`Buying a home in ${page.areaLabel}`, `Comprar casa en ${page.areaLabel}`)}
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {page.localNotes.map((note) => (
                <article key={note.heading}>
                  <h3 className="text-lg font-semibold">{note.heading}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-700">{note.body}</p>
                </article>
              ))}
            </div>
            <p className="mt-8 text-xs leading-5 text-slate-600">
              {say("Check local details at:", "Verifique los detalles locales en (sitios en inglés):")}{" "}
              {page.sources.map((source, i) => (
                <span key={source.url}>
                  {i > 0 ? " · " : ""}
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className={EXT}>
                    {source.name}
                  </a>
                </span>
              ))}
              .
            </p>
          </div>
        </section>

        <div className="pt-14">
          <ZipLocalIntelSection intel={intel} neighbors={neighbors} faqs={faqs} faqHeading={say(`Home loan questions in ${city} ${zip}`, `Preguntas sobre préstamos para casa en ${city} ${zip}`)} lang={lang} />
        </div>

        {page.siblingZips?.length ? (
          <section className="mx-auto max-w-4xl px-6 pt-10">
            <p className="leading-7 text-slate-700">
              {say(`Also in ${city}:`, `También en ${city}:`)}{" "}
              {page.siblingZips.map((sibling, i) => (
                <span key={sibling}>
                  {i > 0 ? ", " : ""}
                  <Link href={lang === "es" && SPANISH_ZIPS.includes(sibling) ? `/es/zip/${sibling}` : `/zip/${sibling}`} className={EXT}>
                    {say(`mortgage help in ${city} ${sibling}`, `ayuda hipotecaria en ${city} ${sibling}`)}
                  </Link>
                </span>
              ))}
              .
            </p>
          </section>
        ) : null}

        <section className="mt-12 bg-[#100d2c] px-6 py-14 text-center text-white">
          <h2 className="text-3xl font-semibold">{say(`Ready to talk about a home in ${zip}?`, `¿Listo para hablar de una casa en ${zip}?`)}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-white/70">
            {say(
              `Answer a few questions and a licensed loan officer who serves ${city} will follow up. No credit check to start.`,
              `Conteste unas preguntas y un oficial de préstamos con licencia que atiende ${city} le contactará. Para empezar no se revisa su crédito.`,
            )}
          </p>
          <Link
            href={intake()}
            className="mt-7 inline-flex min-h-[48px] items-center rounded-full bg-amber-400 px-7 py-3 font-semibold text-[#09081b]"
          >
            {say("Get pre-approved", "Empezar mi preaprobación")}
          </Link>
        </section>

        <section className="mx-auto max-w-4xl px-6 py-10">
          <p className="rounded-2xl bg-slate-50 p-5 text-xs leading-6 text-slate-600 ring-1 ring-slate-200">
            {owner ? (
              <>
                {say(`Loan officer for ZIP code ${zip}:`, `Oficial de préstamos para el código postal ${zip}:`)} {owner.profile.fullName} &middot; NMLS #{owner.profile.nmlsId}
                {owner.profile.company ? ` · ${owner.profile.company}` : ""}
                {owner.profile.companyNmlsId ? ` · ${say("Company NMLS", "NMLS de la empresa")} #${owner.profile.companyNmlsId}` : ""} &middot;{" "}
                <a href={`https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/${owner.profile.nmlsId}`} target="_blank" rel="noopener noreferrer" className="underline">
                  NMLS Consumer Access
                </a>
                .{" "}
              </>
            ) : (
              <>
                {AUTHOR_NAME}
                <FounderLicenseText />.{" "}
              </>
            )}
            {equalHousing}.{" "}
            {say(
              "YPN USA (YPN Inc.) is a marketing technology platform for licensed mortgage loan officers. It is not a lender and does not make credit decisions. Nothing on this page is a rate quote, a loan estimate, a pre-approval or a commitment to lend, and no rate, approval or closing is guaranteed. Loan programs, limits and terms change and are subject to borrower and property qualification.",
              "YPN USA (YPN Inc.) es una plataforma de tecnología de mercadeo para oficiales de préstamos hipotecarios con licencia. No es un prestamista y no toma decisiones de crédito. Nada en esta página es una cotización de tasa, una estimación de préstamo, una preaprobación ni un compromiso de prestar, y no se garantiza ninguna tasa, aprobación ni cierre. Los programas, límites y condiciones de los préstamos cambian y dependen de que el comprador y la propiedad califiquen.",
            )}{" "}
            <Link href="/licensing-disclosures" className="underline">
              {say("Licensing & disclosures", "Licencias y avisos legales (en inglés)")}
            </Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
