import Link from "next/link";
import { StateMarketIndex } from "@/components/state-market/state-market-links";
import { METRO_AREA_HUB_PATH } from "@/content/metro-areas";
import { WP_MARKET_PAGES } from "@/content/wp-import";

const cityMarkets = [...WP_MARKET_PAGES].sort((a, b) => a.title.localeCompare(b.title, "en-US"));

export function WpMarketDirectory() {
  return (
    <div className="mt-5">
      <p className="max-w-xl leading-relaxed text-slate-700">
        Explore the cities where you originate loans and check ZIP code availability for free.
        Your first payment locks an available ZIP code within YPN USA.
      </p>
      <Link
        href="/check-zip"
        className="mt-4 inline-flex rounded-lg bg-violet-700 px-5 py-3 font-semibold text-white hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700"
      >
        Check your ZIP code
      </Link>
      <nav
        aria-labelledby="city-markets-heading"
        className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6"
      >
        <h2 id="city-markets-heading" className="text-xl font-semibold text-slate-900">Browse city markets</h2>
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {cityMarkets.map((market) => (
            <li key={market.slug}>
              <Link href={`/markets/${market.slug}`} prefetch={false} className="font-medium text-violet-700 hover:underline">
                {market.title.replace(/ Mortgage Leads & Marketing for Loan Officers$/, "")}
              </Link>
            </li>
          ))}
        </ul>
        <h2 className="mt-8 text-xl font-semibold text-slate-900">Browse by state</h2>
        <div className="mt-2">
          <StateMarketIndex />
        </div>
        <Link href={METRO_AREA_HUB_PATH} className="mt-5 inline-block font-semibold text-violet-700 underline underline-offset-4">
          Explore the top 100 metro mortgage markets
        </Link>
      </nav>
    </div>
  );
}
