import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OfficerPageChat } from "@/components/assistant/officer-page-chat";
import { PartnerPaymentCalculator } from "@/components/partners/payment-calculator";
import { ZipMarketSnapshot, toZipMarketView } from "@/components/zip-market-snapshot";
import { officerLicenseLines } from "@/lib/compliance/guardrails";
import { zipPlace } from "@/lib/geo/zip-geo";
import { officerChatContext } from "@/lib/live-chat";
import { formatUsPhone, officerPagePath, usPhoneHref } from "@/lib/officer-profile";
import { partnerPagePath, partnerSource, publicPartnerPage } from "@/lib/partner-pages";
import { OPEN_HOUSE_STARTERS, OPEN_HOUSE_STARTERS_ES } from "@/lib/open-house";
import { MARKETING_SITE_URL } from "@/lib/site";
import { estimateZipDemand } from "@/lib/zip-demand";
import { zipMarket } from "@/lib/zip-market";
import { propertyTax } from "@/lib/zip-payment-scenario";

/** Cached for a minute, not force-dynamic, so a page that was taken down is a real 404 (see /lo/[slug]). */
export const revalidate = 60;

export function generateStaticParams(): Array<{ slug: string }> {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

const placeFor = (zip: string) => {
  const place = zipPlace(zip);
  return place?.city ? `${place.city}, ${place.state} ${zip}` : `ZIP code ${zip}`;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = publicPartnerPage(slug);
  if (!found) notFound();
  return {
    title: `Homes and payments in ${placeFor(found.zip)}`.slice(0, 60),
    description: `Home values in ${placeFor(found.zip)}, a payment calculator, and answers from ${found.officer.profile.fullName}, mortgage loan officer.`,
    alternates: { canonical: `${MARKETING_SITE_URL}${partnerPagePath(slug)}` },
    // The ZIP code's own page is the one for search; several of these can exist for the same place.
    robots: { index: false, follow: false },
  };
}

/** A loan officer's market and payment page for one ZIP code, with one real estate agent named on it. */
export default async function PartnerPage({ params }: Props) {
  const { slug } = await params;
  const found = publicPartnerPage(slug);
  if (!found) notFound();
  const { agent, officer, zip } = found;
  const { fullName, company, nmlsId, phone, equalHousing } = officer.profile;
  const place = placeFor(zip);
  const market = zipMarket(zip);
  const demand = estimateZipDemand(zip);
  const chat = officerChatContext(officer.slug);
  const licenseLines = officerLicenseLines({ name: fullName, ...officer.profile });
  const { taxRatePct } = propertyTax(zip, zipPlace(zip)?.state ?? "");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
        <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <p className="text-sm font-semibold text-violet-700">Local home market</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Homes and payments in {place}</h1>
          <div className="mt-6 grid gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2">
            <div>
              <p className="text-sm text-slate-600">Questions about financing</p>
              <p className="mt-1 font-semibold">{fullName}</p>
              <p className="text-sm text-slate-600">Mortgage loan officer{company ? `, ${company}` : ""} · NMLS #{nmlsId}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                {chat ? <a href="#ask" className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">Ask a question</a> : null}
                <a href={usPhoneHref(phone)} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-50">Call {formatUsPhone(phone)}</a>
              </div>
            </div>
            <div>
              <p className="text-sm text-slate-600">Questions about homes</p>
              <p className="mt-1 font-semibold">{agent.name}</p>
              <p className="text-sm text-slate-600">{["Real estate agent", agent.company, agent.license].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
        </header>

        {market ? (
          <section aria-labelledby="market">
            <h2 id="market" className="sr-only">The market in {place}</h2>
            <ZipMarketSnapshot market={toZipMarketView(market)} demandTotal={demand && demand.basis !== "none" ? demand.buyers + demand.movers_in : null} />
          </section>
        ) : null}

        <PartnerPaymentCalculator homePrice={market?.medianHomeValue ?? 400_000} taxRatePct={taxRatePct} />

        {chat ? (
          <div id="ask" className="scroll-mt-4">
            <OfficerPageChat
              officerSlug={chat.slug}
              officerFirstName={chat.firstName}
              disclosures={chat.disclosures}
              funnelSource={partnerSource(slug)}
              intro={`Buying in ${place}? Ask me anything about getting a home loan there.`}
              introEs={`¿Quiere comprar en ${place}? Pregúnteme lo que quiera sobre cómo obtener un préstamo para una casa allí.`}
              starters={OPEN_HOUSE_STARTERS}
              startersEs={OPEN_HOUSE_STARTERS_ES}
            />
          </div>
        ) : null}

        <footer className="text-center text-xs leading-5 text-slate-600">
          <p className="text-sm text-slate-700">This page is made by {fullName}. You can use any real estate agent and any lender you like.</p>
          <p className="mt-2">{fullName} · NMLS #{nmlsId}{company ? ` · ${company}` : ""} · {equalHousing === "lender" ? "Equal Housing Lender" : "Equal Housing Opportunity"}</p>
          {licenseLines.length > 0 ? <p>{licenseLines.join(" · ")}</p> : null}
          <p>Page provided by YPN USA, a marketing technology platform. YPN USA is not a lender or broker.</p>
          <p className="mt-2 space-x-3">
            <Link href={officerPagePath(officer.slug)} className="underline">About {fullName}</Link>
            <Link href="/privacy-policy" className="underline">Privacy Policy</Link>
            <Link href="/licensing-disclosures" className="underline">Licensing &amp; disclosures</Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
