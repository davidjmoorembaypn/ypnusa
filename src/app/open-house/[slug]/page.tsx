import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OfficerPageChat } from "@/components/assistant/officer-page-chat";
import { officerLicenseLines } from "@/lib/compliance/guardrails";
import { flyerPartnerLine } from "@/lib/flyer";
import { officerChatContext } from "@/lib/live-chat";
import { formatUsPhone, officerPagePath, usPhoneHref } from "@/lib/officer-profile";
import { figuresCurrent, OPEN_HOUSE_STARTERS, OPEN_HOUSE_STARTERS_ES, openHouseIntro, PUBLIC_PAGE_MAX_AGE_MS, openHousePath, openHouseSource, paymentExample, publicOpenHouse } from "@/lib/open-house";
import { MARKETING_SITE_URL } from "@/lib/site";

/** Cached for a minute, not force-dynamic, so a missing home is a real 404 (see /lo/[slug]). */
export const revalidate = 60;

export function generateStaticParams(): Array<{ slug: string }> {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = publicOpenHouse((await params).slug);
  if (!found) notFound();
  return {
    title: `Open house: ${found.home.address}`.slice(0, 60),
    description: `Financing questions about ${found.home.address}? Ask ${found.officer.profile.fullName}, mortgage loan officer.`,
    alternates: { canonical: `${MARKETING_SITE_URL}${openHousePath(found.home)}` },
    // One listing for a few days: useful to someone who scanned the flyer, not a search result.
    robots: { index: false, follow: false },
  };
}

export default async function PublicOpenHousePage({ params }: Props) {
  const found = publicOpenHouse((await params).slug);
  if (!found) notFound();
  const { home, officer } = found;
  const { fullName, company, nmlsId, phone, equalHousing } = officer.profile;
  // Judged a little ahead, because this copy of the page can still be shown for a few minutes.
  const example = figuresCurrent(home, new Date(new Date().getTime() + PUBLIC_PAGE_MAX_AGE_MS)) ? paymentExample(home) : null;
  const chat = officerChatContext(officer.slug);
  const partnerLine = flyerPartnerLine(home);
  const licenseLines = officerLicenseLines({ name: fullName, ...officer.profile });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
        <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <p className="text-sm font-semibold text-violet-700">Open house{home.when ? ` · ${home.when}` : ""}</p>
          <h1 className="mt-2 break-words text-3xl font-semibold tracking-tight sm:text-4xl">{home.address}</h1>
          <p className="mt-2 text-lg text-slate-700">Listed at {money.format(home.priceUsd)}</p>
          {partnerLine ? <p className="mt-1 text-sm text-slate-600">{partnerLine}</p> : null}
          <div className="mt-6 border-t border-slate-200 pt-5">
            <p className="font-semibold">Questions about financing it? Ask {fullName}.</p>
            <p className="text-sm text-slate-600">Mortgage loan officer{company ? `, ${company}` : ""} · NMLS #{nmlsId}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              {chat ? <a href="#ask" className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">Ask Cerebro about this home</a> : null}
              <a href={usPhoneHref(phone)} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-50">Call {formatUsPhone(phone)}</a>
              <Link href={officerPagePath(officer.slug)} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-semibold hover:bg-slate-50">About {fullName.split(/\s+/)[0]}</Link>
            </div>
          </div>
        </header>

        <section aria-labelledby="example" className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 id="example" className="text-xl font-semibold">What a monthly payment could look like</h2>
          {example ? (
            <>
              <p className="mt-2 text-slate-700">An example with numbers from {fullName}, entered {day.format(new Date(home.figuresAt))}. Yours will be different.</p>
              <table className="mt-4 w-full text-left">
                <caption className="sr-only">Example monthly payment, line by line</caption>
                <tbody>
                  {example.lines.map((line) => (
                    <tr key={line.label} className="border-b border-slate-100">
                      <th scope="row" className="py-2 pr-4 font-normal text-slate-700">{line.label}</th>
                      <td className="py-2 text-right tabular-nums">{money.format(line.monthlyUsd)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="py-3 pr-4 font-semibold">Total per month</th>
                    <td className="py-3 text-right text-lg font-semibold tabular-nums">{money.format(example.totalMonthlyUsd)}</td>
                  </tr>
                </tbody>
              </table>
              {/* Stated together and at full size: an ad that shows a payment has to show these terms too. */}
              <p className="mt-3 leading-7 text-slate-800">
                Based on {money.format(example.downPaymentUsd)} down ({home.downPaymentPct}%), a {money.format(example.loanUsd)} loan at a {home.ratePct}% fixed rate, <strong>{home.aprPct}% APR</strong>, and {example.payments} monthly payments of principal and interest over {home.termYears} years.
                {example.mortgageInsuranceMissing ? " Mortgage insurance is not included. It is often required with less than 20% down and would make the payment higher." : ""}
              </p>
              <p className="mt-3 text-sm leading-6 text-slate-600">Rates change daily and depend on your credit, the home and the loan. Taxes and insurance are estimates and can go up.</p>
            </>
          ) : (
            <p className="mt-2 text-slate-700">Rates change daily, so we don&rsquo;t keep an old example here. Ask {fullName} for current numbers.</p>
          )}
          <p className="mt-3 text-sm leading-6 text-slate-600">This is not a rate quote, a loan offer or an approval. Marketing technology only — not a commitment to lend. Cerebro, the AI assistant below, never quotes or locks rates or makes credit decisions.</p>
        </section>

        {chat ? (
          <div id="ask" className="scroll-mt-4">
          <OfficerPageChat officerSlug={chat.slug} officerFirstName={chat.firstName} disclosures={chat.disclosures} funnelSource={openHouseSource(home)} intro={openHouseIntro(home)} introEs={openHouseIntro(home, "es")} starters={OPEN_HOUSE_STARTERS} startersEs={OPEN_HOUSE_STARTERS_ES} />
          </div>
        ) : null}

        <footer className="text-center text-xs leading-5 text-slate-600">
          <p>{fullName} · NMLS #{nmlsId}{company ? ` · ${company}` : ""} · {equalHousing === "lender" ? "Equal Housing Lender" : "Equal Housing Opportunity"}</p>
          {licenseLines.length > 0 ? <p>{licenseLines.join(" · ")}</p> : null}
          <p>Page provided by YPN USA, a marketing technology platform. YPN USA is not a lender or broker.</p>
          <p className="mt-2 space-x-3">
            <Link href="/privacy-policy" className="underline">Privacy Policy</Link>
            <Link href="/licensing-disclosures" className="underline">Licensing &amp; disclosures</Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
