import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SponsorApplicationForm } from "@/components/sponsor-application-form";
import { SponsorCard } from "@/components/sponsored-attorneys";
import { ADVERTISE_DESCRIPTION, ADVERTISE_DISCLOSURE, ADVERTISE_FAQS, ADVERTISE_PATH, ADVERTISE_TITLE, SAMPLE_SPONSOR, SPONSOR_PLANS } from "@/content/advertise";
import { PROBATE_PATH } from "@/content/probate-guide";
import { BUSINESS_EMAIL } from "@/lib/author";
import { faqJsonLd, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL, marketingUrl } from "@/lib/site";

export const metadata: Metadata = marketingMetadata({ title: ADVERTISE_TITLE, description: ADVERTISE_DESCRIPTION, path: ADVERTISE_PATH, absoluteTitle: true });

const WEB_PAGE = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${marketingUrl(ADVERTISE_PATH)}#webpage`,
  url: marketingUrl(ADVERTISE_PATH),
  name: ADVERTISE_TITLE,
  description: ADVERTISE_DESCRIPTION,
  inLanguage: "en-US",
  isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
  publisher: { "@id": `${MARKETING_SITE_URL}/#organization` },
};

const H2 = "text-2xl font-semibold tracking-tight sm:text-3xl";
const A = "font-semibold text-violet-800 underline";
const REQUIREMENTS = [
  ["The word “Advertisement”", "On the block and on every card. It can't be turned off."],
  ["A named, responsible attorney", "A licensed person who answers for the ad, not only a firm name."],
  ["The law firm's name and a real office", "City or county, and state."],
  ["A results notice", "“Prior results do not guarantee a similar outcome” on every card."],
] as const;

export default function AdvertisePage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader tone="light" />
      <main id="main-content" className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(WEB_PAGE) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(ADVERTISE_FAQS)) }} />
        <Breadcrumbs tone="light" items={[{ name: "Home", href: "/" }, { name: "Advertise", href: ADVERTISE_PATH }]} />

        <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-violet-800">Media kit for probate and estate law firms</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Advertise to families dealing with an inherited home</h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-slate-700">
          Our <Link href={PROBATE_PATH} className={A}>guide to probate mortgages and inherited homes</Link> is written for homeowners, executors and heirs working out property transfers, sibling buyouts and probate real
          estate. Your firm can appear there as a paid, clearly labeled listing at a flat monthly rate.
        </p>
        <p className="mt-4 max-w-3xl leading-7 text-slate-700">
          YPN USA is based in Dinuba, California. Our home market is the Central Valley: Visalia, Fresno, Clovis, and Tulare and Fresno counties. The site covers markets across the country.
        </p>
        <a href="#apply" className="mt-7 inline-flex min-h-12 items-center rounded-full bg-slate-900 px-6 text-sm font-semibold text-white">Apply for a listing</a>
        <p className="mt-8 rounded-2xl border-2 border-slate-400 bg-white p-5 text-sm font-medium leading-6">{ADVERTISE_DISCLOSURE}</p>

        <section aria-labelledby="plans" className="mt-14">
          <h2 id="plans" className={H2}>Three flat-rate placements</h2>
          <p className="mt-3 text-slate-700">Each is one flat monthly price, quoted in writing before you commit. No referral fees, no per-lead charges and no share of any fee.</p>
          <ul className="mt-6 grid gap-5 lg:grid-cols-3">
            {SPONSOR_PLANS.map((plan) => (
              <li key={plan.name} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">{plan.summary}</p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-700">{plan.points.map((point) => <li key={point}>{point}</li>)}</ul>
                <p className="mt-auto pt-4 font-semibold">Flat monthly rate</p>
                <a href="#apply" className={`${A} mt-1 inline-flex min-h-11 items-center text-sm`}>Ask for a quote<span className="sr-only"> for {plan.name}</span></a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="preview" className="mt-14">
          <h2 id="preview" className={H2}>How your listing will look</h2>
          <p className="mt-3 text-slate-700">This is the same card the guide uses, filled in with a made-up firm.</p>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border-2 border-slate-400 bg-slate-100 p-5">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-800">Sample, not a real firm</p>
              <SponsorCard sponsor={SAMPLE_SPONSOR} sample />
            </div>
            <dl className="space-y-4">
              {REQUIREMENTS.map(([title, text]) => (
                <div key={title}>
                  <dt className="font-semibold">{title}</dt>
                  <dd className="text-sm leading-6 text-slate-700">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className="mt-5 max-w-3xl text-sm leading-6 text-slate-700">
            We built the card with attorney advertising rules in mind, including California Business and Professions Code section 6157 and the sections after it, and New York Rule 7.1. That isn&rsquo;t legal advice or a
            compliance guarantee. Your firm decides whether its ad meets the rules that apply to it.
          </p>
        </section>

        <section aria-labelledby="apply" className="mt-14">
          <h2 id="apply" className={`${H2} scroll-mt-24`}>Apply for a listing</h2>
          <p className="mb-6 mt-3 text-slate-700">
            We check each application by hand. Nothing is published until we approve it and agree terms with you. Prefer email? Write to{" "}
            <a href={`mailto:${BUSINESS_EMAIL}?subject=Law%20firm%20advertising`} className={A}>{BUSINESS_EMAIL}</a>.
          </p>
          <SponsorApplicationForm />
        </section>

        <section aria-labelledby="faq" className="mt-14">
          <h2 id="faq" className={H2}>Questions from law firms</h2>
          <dl className="mt-5 space-y-5">
            {ADVERTISE_FAQS.map((item) => (
              <div key={item.q} className="rounded-2xl border border-slate-200 bg-white p-5">
                <dt className="font-semibold">{item.q}</dt>
                <dd className="mt-2 leading-7 text-slate-700">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
