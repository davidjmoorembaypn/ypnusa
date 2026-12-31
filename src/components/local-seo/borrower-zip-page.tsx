import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ZipLocalIntelSection } from "@/components/local-seo/zip-local-intel";
import { BorrowerQuickStart, TrackedPhoneLink } from "@/components/local-seo/borrower-quick-start";
import { borrowerProgramSections, type BorrowerZipPageData } from "@/content/borrower-zip-pages";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import { ZipOfficerJsonLd } from "@/components/local-seo/zip-officer-section";
import { DownPaymentQuiz } from "@/components/local-seo/down-payment-quiz";
import type { HelpArea } from "@/content/down-payment-help";
import { ZipPaymentEstimate } from "@/components/local-seo/zip-payment-estimate";
import type { ZipPaymentScenario } from "@/lib/zip-payment-scenario";
import type { ZipLocalIntel } from "@/content/zip-local-intel";
import { BUSINESS_ADDRESS, BUSINESS_NAME, BUSINESS_TELEPHONE } from "@/lib/business-profile";
import { FounderLicenseText } from "@/components/founder-disclosure";
import { AUTHOR_NAME, BUSINESS_PHONE_DISPLAY } from "@/lib/author";
import type { ZipDistance } from "@/lib/geo/zip-geo";
import { serializeJsonLd } from "@/lib/local-seo";
import { formatUsPhone, officerPagePath, usPhoneHref, type PublicOfficerPage } from "@/lib/officer-profile";
import { ORGANIZATION_ID } from "@/lib/seo";
import { officerServiceId } from "@/lib/seo/officer-page-json-ld";
import { zipCanonicalUrl } from "@/lib/zip-index";

const EXT = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";

/**
 * Borrower landing page for one ZIP code (data in src/content/borrower-zip-pages.ts). Built for the
 * searches home buyers make ("FHA loans Visalia", "mortgage pre-approval Visalia"), with a short
 * first step above the fold that opens the borrower intake tagged with this ZIP code, so the lead
 * routes to the loan officer who holds it.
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
}: {
  page: BorrowerZipPageData;
  intel: ZipLocalIntel;
  neighbors: ZipDistance[];
  owner: PublicOfficerPage | null;
  scenario: ZipPaymentScenario | null;
  helpArea: HelpArea | null;
}) {
  const { zip, city, stateCode, county } = page;
  const canonical = zipCanonicalUrl(zip);
  const programs = borrowerProgramSections(page);
  const faqs = [...page.faqs, ...intel.faqs];
  const contactPhone = owner ? usPhoneHref(owner.profile.phone) : BUSINESS_TELEPHONE;
  const contactPhoneDisplay = owner ? formatUsPhone(owner.profile.phone) : BUSINESS_PHONE_DISPLAY;
  const equalHousing = owner?.profile.equalHousing === "lender" ? "Equal Housing Lender" : "Equal Housing Opportunity";
  const title = `Home loans in ${city}, ${stateCode} ${zip}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        inLanguage: "en-US",
        about: { "@id": `${canonical}#service` },
        mainEntity: { "@id": `${canonical}#service` },
      },
      {
        "@type": "Service",
        "@id": `${canonical}#service`,
        name: `Mortgage loan officer matching in ${city}, ${stateCode} ${zip}`,
        serviceType: "Connecting home buyers and homeowners with a licensed mortgage loan officer",
        description: `Borrowers in ${city} ZIP code ${zip} answer a few questions and a licensed loan officer who serves the ZIP code follows up about FHA, VA, conventional, first-time buyer and refinance options.`,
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
      <main id="main-content">
        <section className="relative isolate overflow-hidden bg-[#09081b] text-white">
          <div className="ypn-aurora pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[1fr_24rem] lg:items-center lg:py-20">
            <div>
              <Breadcrumbs
                items={[{ name: "Home", href: "/" }, { name: "Mortgage loans", href: "/mortgage-loans" }, { name: `${city} ${zip}` }]}
                className="mb-6"
              />
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-amber-300">
                {city}, {stateCode} · {county}
              </p>
              <h1 className="mt-4 text-balance text-4xl font-semibold leading-tight lg:text-5xl">{title}</h1>
              <p className="mt-3 text-lg font-semibold text-amber-200">FHA · VA · Conventional · First-time buyers · Pre-approval · Refinance</p>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-white/80">{page.intro}</p>
              <p className="mt-5 text-sm text-white/70">
                Prefer to talk?{" "}
                <TrackedPhoneLink phone={contactPhone} display={contactPhoneDisplay} zip={zip} className="font-semibold text-white underline underline-offset-2" />
              </p>
            </div>
            <BorrowerQuickStart zip={zip} city={city} />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pt-12">
          <div className="grid gap-6 rounded-3xl border border-slate-200 p-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">Your loan officer for {zip}</p>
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
                  <h2 className="mt-2 text-2xl font-semibold">A licensed mortgage loan officer serving {city}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Requests for {zip} go to the loan officer who serves this ZIP code on YPN USA.
                  </p>
                </>
              )}
              <p className="mt-3 text-sm leading-6 text-slate-700">
                Looking for a mortgage lender in {city}? YPN USA is not a lender. It connects you with a licensed loan officer, who can explain programs, run a
                pre-approval and work with lenders on your loan.
              </p>
            </div>
            <TrackedPhoneLink
              phone={contactPhone}
              display={`Call ${contactPhoneDisplay}`}
              zip={zip}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-slate-950 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800"
            />
          </div>
        </section>

        {scenario ? <ZipPaymentEstimate scenario={scenario} /> : null}

        {helpArea ? <DownPaymentQuiz area={helpArea} /> : null}

        <section aria-labelledby="programs-heading" className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">Loan options</p>
          <h2 id="programs-heading" className="mt-2 text-3xl font-semibold">
            Mortgage options for {city} buyers and homeowners
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {programs.map((program) => (
              <article key={program.key} id={program.key} className="flex flex-col rounded-2xl border border-slate-200 p-6">
                <h3 className="text-xl font-semibold">{program.heading}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-700">{program.body}</p>
                <p className="mt-3 text-sm leading-6 text-slate-900">{page.programNotes[program.key]}</p>
                <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-sm">
                  <Link href={borrowerIntakeHref(zip, program.intakeProgram)} className="font-semibold text-violet-700 hover:text-violet-900">
                    Start here →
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
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-700">Local know-how</p>
            <h2 id="local-heading" className="mt-2 text-3xl font-semibold">
              Buying a home in {page.areaLabel}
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
              Check local details at:{" "}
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
          <ZipLocalIntelSection intel={intel} neighbors={neighbors} faqs={faqs} faqHeading={`Home loan questions in ${city} ${zip}`} />
        </div>

        {page.siblingZips?.length ? (
          <section className="mx-auto max-w-4xl px-6 pt-10">
            <p className="leading-7 text-slate-700">
              Also in {city}:{" "}
              {page.siblingZips.map((sibling, i) => (
                <span key={sibling}>
                  {i > 0 ? ", " : ""}
                  <Link href={`/zip/${sibling}`} className={EXT}>
                    mortgage help in {city} {sibling}
                  </Link>
                </span>
              ))}
              .
            </p>
          </section>
        ) : null}

        <section className="mt-12 bg-[#100d2c] px-6 py-14 text-center text-white">
          <h2 className="text-3xl font-semibold">Ready to talk about a home in {zip}?</h2>
          <p className="mx-auto mt-3 max-w-2xl text-white/70">
            Answer a few questions and a licensed loan officer who serves {city} will follow up. No credit check to start.
          </p>
          <Link
            href={borrowerIntakeHref(zip)}
            className="mt-7 inline-flex min-h-[48px] items-center rounded-full bg-amber-400 px-7 py-3 font-semibold text-[#09081b]"
          >
            Get pre-approved
          </Link>
        </section>

        <section className="mx-auto max-w-4xl px-6 py-10">
          <p className="rounded-2xl bg-slate-50 p-5 text-xs leading-6 text-slate-600 ring-1 ring-slate-200">
            {owner ? (
              <>
                Loan officer for ZIP code {zip}: {owner.profile.fullName} &middot; NMLS #{owner.profile.nmlsId}
                {owner.profile.company ? ` · ${owner.profile.company}` : ""}
                {owner.profile.companyNmlsId ? ` · Company NMLS #${owner.profile.companyNmlsId}` : ""} &middot;{" "}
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
            {equalHousing}. YPN USA (YPN Inc.) is a marketing technology platform for licensed mortgage loan officers. It is not a lender and does not make
            credit decisions. Nothing on this page is a rate quote, a loan estimate, a pre-approval or a commitment to lend, and no rate, approval or closing
            is guaranteed. Loan programs, limits and terms change and are subject to borrower and property qualification.{" "}
            <Link href="/licensing-disclosures" className="underline">
              Licensing &amp; disclosures
            </Link>
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
