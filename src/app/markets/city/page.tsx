import type { Metadata } from "next";
import Link from "next/link";
import { NextStepBlock } from "@/components/next-step";
import { borrowerStep } from "@/lib/cta/next-steps";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { CITY_MARKETS, CITY_MARKET_HUB_PATH, CITY_MARKET_YEAR, cityMarketPath } from "@/content/city-markets";
import { formatCount } from "@/content/market-report";
import { cityMarketModel } from "@/lib/city-market";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { marketingMetadata } from "@/lib/seo";

export const metadata: Metadata = marketingMetadata({
  title: "City Home Loan Markets: Local Lending Data | YPN USA",
  description: `Local ${CITY_MARKET_YEAR} home loan numbers for Fresno, Clovis, Visalia, Bakersfield and Houston, with home values by ZIP code and down payment examples.`,
  path: CITY_MARKET_HUB_PATH,
  absoluteTitle: true,
});

export default function CityMarketHub() {
  const crumbs = homeTrail({ name: "City home loan markets", href: CITY_MARKET_HUB_PATH });
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <section className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
          <Breadcrumbs items={crumbs} tone="light" />
          <h1 className="mt-6 text-4xl font-semibold text-[#13254a]">City home loan markets</h1>
          <p className="mt-4 max-w-3xl text-lg text-slate-700">
            What home loans looked like in {CITY_MARKET_YEAR} where you live: loan types, average loan size, how often applications were denied, and what homes cost by ZIP code. Pick a city, then find the loan officer for your ZIP code.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {CITY_MARKETS.map((c) => {
              const m = cityMarketModel(c);
              return (
                <li key={c.slug} className="rounded-2xl border border-slate-200 p-5">
                  <h2 className="text-xl font-semibold text-[#13254a]">
                    <Link href={cityMarketPath(c)} className="underline">{c.city}, {c.state}</Link>
                  </h2>
                  <p className="mt-2 text-sm text-slate-700">
                    {formatCount(m.stats.originations)} home loans in {c.metroShort}; {m.stats.fhaShare}% FHA, {m.stats.vaShare}% VA, {m.stats.denialRate}% of decided applications denied.
                  </p>
                </li>
              );
            })}
          </ul>
          <NextStepBlock step={borrowerStep("markets-city")} source="markets_city_hub" className="mt-10" />
          <p className="mt-8 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-700">
            Marketing technology only — not a commitment to lend. Lending numbers are public HMDA data for each metro area; they are not rate quotes or credit decisions.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
