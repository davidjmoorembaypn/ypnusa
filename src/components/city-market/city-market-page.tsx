import Link from "next/link";
import { siloSafeHref } from "@/lib/silo-links";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { TrackedLink } from "@/components/tracked-link";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { HMDA_SOURCE_URL, formatCount, formatDollars } from "@/content/market-report";
import { CITY_HMDA_FETCHED_ON } from "@/content/city-markets-data";
import { METRO_AREA_DATA_FETCHED_ON } from "@/content/metro-areas-data";
import {
  CITY_MARKET_FUNNEL_SOURCE,
  CITY_MARKET_HUB_PATH,
  CITY_MARKET_INTAKE_HREF,
  CITY_MARKET_YEAR,
  CITY_MARKETS,
  cityMarketPath,
  type CityMarket,
} from "@/content/city-markets";
import { cityHomeLabel, cityMarketModel } from "@/lib/city-market";

const MAX_ZIP_LINKS = 40;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-bold text-[#13254a]">{value}</p>
      {note ? <p className="mt-1 text-sm text-slate-600">{note}</p> : null}
    </div>
  );
}

/**
 * A homebuyer-facing city market page. Server-rendered. It carries no plans or pricing link and no
 * loan-officer marketing copy; the call to action leads borrowers to the loan officer for their ZIP code.
 */
export function CityMarketPage({ market, origin = MARKETING_SITE_URL }: { market: CityMarket; origin?: string }) {
  const model = cityMarketModel(market);
  const { stats, housing, tableZips } = model;
  const path = cityMarketPath(market);
  const url = `${origin}${path}`;
  const place = `${market.city}, ${market.state}`;
  const others = CITY_MARKETS.filter((c) => c.slug !== market.slug);
  const zipLinks = housing ? [...housing.zips].sort((a, b) => a.zip.localeCompare(b.zip)).slice(0, MAX_ZIP_LINKS) : [];
  const dataDate = CITY_HMDA_FETCHED_ON > METRO_AREA_DATA_FETCHED_ON ? CITY_HMDA_FETCHED_ON : METRO_AREA_DATA_FETCHED_ON;
  // Homeowner page: the trail stays in the homeowner pages (the state hubs are loan officer market reports).
  const crumbs = homeTrail({ name: "City home loan markets", href: CITY_MARKET_HUB_PATH }, { name: place, href: path });
  const related = market.related.filter((link) => siloSafeHref(link.href, "homeowner") !== null);

  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#page`,
    url,
    name: model.title,
    description: model.description,
    inLanguage: "en-US",
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    publisher: { "@id": ORGANIZATION_ID },
    about: { "@type": "Place", name: place },
    audience: { "@type": "Audience", audienceType: "Homebuyers and homeowners" },
  };
  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${url}#dataset`,
    url,
    name: `Home mortgage originations and application outcomes for ${market.areaName}, ${CITY_MARKET_YEAR}`,
    description: `Public HMDA counts of originated home loans by loan type and purpose, and application outcomes, for ${market.areaName}.`,
    creator: { "@id": ORGANIZATION_ID },
    isBasedOn: HMDA_SOURCE_URL,
    citation: `Consumer Financial Protection Bureau and FFIEC, Home Mortgage Disclosure Act (HMDA) data, ${CITY_MARKET_YEAR}, MSA/MD ${market.hmdaCode}`,
    temporalCoverage: String(CITY_MARKET_YEAR),
    spatialCoverage: { "@type": "Place", name: market.areaName },
    isAccessibleForFree: true,
    dateModified: dataDate,
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(webPage) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(dataset) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(model.faq)) }} />

        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
            <Breadcrumbs items={crumbs} tone="light" />
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">
              {market.stateName} home loan market · {CITY_MARKET_YEAR} public lending data
            </p>
            <h1 className="mt-3 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">{model.h1}</h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-700">{model.intro}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 font-semibold">
              <TrackedLink
                href={CITY_MARKET_INTAKE_HREF}
                event="generate_lead_click"
                eventParams={{ source: CITY_MARKET_FUNNEL_SOURCE }}
                className="inline-flex min-h-12 items-center rounded-full bg-[#13254a] px-6 text-white"
              >
                Talk to the loan officer for your ZIP code
              </TrackedLink>
              <a href="#zip-codes" className="text-[#13254a] underline">
                Find your {market.city} ZIP code
              </a>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label={`Home loans ${CITY_MARKET_YEAR}`} value={formatCount(stats.originations)} note={market.metroShort} />
              <Stat label="Average loan" value={formatDollars(stats.avgLoan)} note={`purchase ${formatDollars(stats.avgPurchaseLoan)}`} />
              <Stat label="FHA / VA share" value={`${stats.fhaShare}% / ${stats.vaShare}%`} note={`conventional ${stats.conventionalShare}%`} />
              <Stat label="Applications denied" value={`${stats.denialRate}%`} note="of those decided" />
            </div>
          </div>
        </section>

        <section className="py-12" aria-labelledby="loan-mix-heading">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 id="loan-mix-heading" className="text-3xl font-semibold text-[#13254a]">
              What kinds of home loans {market.metroShort} used in {CITY_MARKET_YEAR}
            </h2>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[440px] text-left text-sm">
                <caption className="sr-only">Home loans by type for {market.areaName}, {CITY_MARKET_YEAR}</caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3">Loan type</th>
                    <th scope="col" className="px-4 py-3 text-right">Loans</th>
                    <th scope="col" className="px-4 py-3 text-right">Share</th>
                    <th scope="col" className="px-4 py-3 text-right">Average loan</th>
                  </tr>
                </thead>
                <tbody>
                  {model.loanTypeRows.map((row) => (
                    <tr key={row.label} className="border-t border-slate-200">
                      <th scope="row" className="px-4 py-2 font-medium">{row.label}</th>
                      <td className="px-4 py-2 text-right">{formatCount(row.count)}</td>
                      <td className="px-4 py-2 text-right">{row.share}%</td>
                      <td className="px-4 py-2 text-right">{row.avg === null ? "Too few" : formatDollars(row.avg)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-600">
              Originated home loans in {market.areaName}, all reporting lenders. Loan amounts are reported to the middle of a $10,000 range.
            </p>
          </div>
        </section>

        {housing ? (
          <section className="border-t border-slate-200 bg-slate-50 py-12" aria-labelledby="home-values-heading">
            <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
              <h2 id="home-values-heading" className="text-3xl font-semibold text-[#13254a]">
                What homes cost in {market.city}, and what you would put down
              </h2>
              {model.context[0] ? <p className="mt-3 max-w-3xl text-slate-700">{model.context[0]}</p> : null}
              <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <caption className="sr-only">Census median home value by {market.city} ZIP code with example down payments</caption>
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-3">ZIP code</th>
                      <th scope="col" className="px-4 py-3 text-right">Median home value</th>
                      <th scope="col" className="px-4 py-3 text-right">3.5% down</th>
                      <th scope="col" className="px-4 py-3 text-right">20% down</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableZips.map((z) => (
                      <tr key={z.zip} className="border-t border-slate-200">
                        <th scope="row" className="px-4 py-2 font-medium">
                          <Link href={`/zip/${z.zip}`} className="text-[#13254a] underline">{z.zip}</Link>
                        </th>
                        <td className="px-4 py-2 text-right">{cityHomeLabel(z)}</td>
                        <td className="px-4 py-2 text-right">{formatDollars(Math.round((z.homeValue * 0.035) / 100) * 100)}</td>
                        <td className="px-4 py-2 text-right">{formatDollars(Math.round((z.homeValue * 0.2) / 100) * 100)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-slate-600">
                {housing.zips.length > tableZips.length ? `Five of ${housing.zips.length} ${market.city} ZIP codes with a Census value, spread from lowest to highest. ` : ""}
                Source: Census median value of owner-occupied homes. Down payments are plain arithmetic on that value, not a loan offer, and closing costs are extra.
              </p>
              {model.context[1] ? <p className="mt-6 max-w-3xl text-slate-700">{model.context[1]}</p> : null}
            </div>
          </section>
        ) : null}

        <section className="py-12" aria-labelledby="angles-heading">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 id="angles-heading" className="text-3xl font-semibold text-[#13254a]">
              Three things that stand out in {market.city}&apos;s loan mix
            </h2>
            <p className="mt-3 max-w-3xl text-slate-700">
              These are picked from the numbers above, not from a template: each one is where {market.metroShort} sits furthest from the typical large metro.
            </p>
            <div className="mt-6 grid gap-5 lg:grid-cols-3">
              {model.angles.map((angle) => (
                <article key={angle.key} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="text-lg font-semibold text-[#13254a]">{angle.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">{angle.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">{market.city} home loan questions</h2>
            <div className="mt-8 space-y-4">
              {model.faq.map((item) => (
                <details key={item.q} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <summary className="cursor-pointer font-semibold">{item.q}</summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="zip-codes" className="scroll-mt-24 py-12" aria-labelledby="zip-heading">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 id="zip-heading" className="text-3xl font-semibold text-[#13254a]">Find the loan officer for your {market.city} ZIP code</h2>
            <p className="mt-3 max-w-3xl text-slate-700">
              Each ZIP code on YPN USA is held by one licensed loan officer once it is claimed. Pick your ZIP code to see its page, or answer a few questions and the loan officer for your ZIP code will follow up. It is free and carries no obligation.
            </p>
            {zipLinks.length ? (
              <ul className="mt-6 flex flex-wrap gap-2" aria-label={`${market.city} ZIP codes`}>
                {zipLinks.map((z) => (
                  <li key={z.zip}>
                    <Link href={`/zip/${z.zip}`} className="inline-flex rounded-full border border-slate-300 px-3 py-1 text-sm text-[#13254a] hover:bg-slate-50">
                      {z.zip}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-6">
              <TrackedLink
                href={CITY_MARKET_INTAKE_HREF}
                event="generate_lead_click"
                eventParams={{ source: `${CITY_MARKET_FUNNEL_SOURCE}-zip` }}
                className="inline-flex min-h-12 items-center rounded-full bg-[#13254a] px-6 font-semibold text-white"
              >
                Start with a few questions
              </TrackedLink>
            </div>
            {related.length || others.length ? (
              <nav aria-label="Related pages" className="mt-8">
                <h3 className="text-lg font-semibold text-[#13254a]">Keep reading</h3>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {related.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-[#13254a] underline">{link.label}</Link>
                    </li>
                  ))}
                  {others.map((c) => (
                    <li key={c.slug}>
                      <Link href={cityMarketPath(c)} className="text-[#13254a] underline">{c.city}, {c.state} home loans</Link>
                    </li>
                  ))}
                  <li>
                    <Link href={CITY_MARKET_HUB_PATH} className="text-[#13254a] underline">All city home loan markets</Link>
                  </li>
                </ul>
              </nav>
            ) : null}
          </div>
        </section>

        <section className="border-t border-slate-200 py-10">
          <div className="mx-auto w-full max-w-4xl px-4 text-sm leading-relaxed text-slate-700 sm:px-6">
            <h2 className="text-2xl font-semibold text-[#13254a]">Source and method</h2>
            <p className="mt-3">
              Lending numbers are public Home Mortgage Disclosure Act data from the CFPB and FFIEC (
              <a href={HMDA_SOURCE_URL} className="font-semibold text-[#13254a] underline" rel="noopener">HMDA Data Browser</a>
              ), {CITY_MARKET_YEAR}, for HMDA metro area {market.hmdaCode} ({market.areaName}), all reporting lenders. HMDA is reported for metro areas, so the loan counts, shares and averages describe {market.metroShort}, not {market.city} alone. Typical-metro comparisons use the 100 metro areas with the most {CITY_MARKET_YEAR} HMDA records. Home values are Census medians for {market.city} ZIP codes. Retrieved {dataDate}.
            </p>
            <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-700">
              Marketing technology only — not a commitment to lend. YPN USA is not a lender, broker or bank, and nothing here is a rate quote, a credit decision or a promise of approval. This is an educational overview, not legal or tax advice. See{" "}
              <Link href="/licensing-disclosures" className="underline">Licensing &amp; Disclosures</Link>. Equal Housing Opportunity.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
