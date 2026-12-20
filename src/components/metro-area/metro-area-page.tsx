import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TerritoryClaim } from "@/components/territory-claim";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/seo/breadcrumbs";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { HMDA_SOURCE_URL, averageLoan, formatCount, formatDollars, sharePercent, type CountSum } from "@/content/market-report";
import { METRO_AREA_DATA_FETCHED_ON } from "@/content/metro-areas-data";
import {
  METRO_AREAS,
  METRO_AREA_HUB_PATH,
  METRO_AREA_YEAR,
  metroAreaData,
  metroAreaDataDescription,
  metroAreaDescription,
  metroAreaFaq,
  metroAreaFindings,
  metroAreaIntro,
  metroAreaPath,
  metroAreaPeerNotes,
  metroAreaPeers,
  metroAreaPlace,
  metroAreaPlays,
  metroAreaTitle,
  metroAreaYpnFit,
  statsFor,
  type MetroArea,
} from "@/content/metro-areas";
import { homeValueLabel, metroAreaHousing, nearestMetroAreas } from "@/lib/metro-area-housing";
import { stateCrumb } from "@/lib/state-markets";
import { metroAreaZips } from "@/lib/metro-area-zips";
import { MARKET_LABEL } from "@/lib/zip-market";
import { MetroPaymentCalculator } from "@/components/metro-area/metro-payment-calculator";
import { metroReportLinks } from "@/lib/seo/contextual-links";
import { FOCUS_CITY_PAGES, FOCUS_METRO_SLUGS, metroLocalNotes } from "@/content/metro-focus";
import { formatUsd } from "@/lib/format";
import { paymentBreakdown } from "@/lib/home-calc";
import CONSOLIDATED from "@/content/consolidated-pages.json";
import { HOT_MARKET_PREV_YEAR, HOT_MARKET_YEAR, hotMarketForMetroPath } from "@/content/hot-markets";

/** Same starting example as the site's other payment calculators. Not a quote and not a market rate. */
const EXAMPLE_RATE_PCT = 6.7;

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-bold text-[#13254a]">{value}</p>
      {note ? <p className="mt-1 text-sm text-slate-600">{note}</p> : null}
    </div>
  );
}

function Breakdown({ caption, rows, total, unit }: { caption: string; rows: Array<[string, CountSum]>; total: number; unit: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full min-w-[440px] text-left text-sm">
        <caption className="bg-slate-50 px-4 py-3 text-left font-semibold text-[#13254a]">{caption}</caption>
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
          <tr>
            <th scope="col" className="px-4 py-2">{unit}</th>
            <th scope="col" className="px-4 py-2 text-right">Count</th>
            <th scope="col" className="px-4 py-2 text-right">Share</th>
            <th scope="col" className="px-4 py-2 text-right">Avg amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, cs]) => (
            <tr key={label} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="px-4 py-2 font-medium">{label}</th>
              <td className="px-4 py-2 text-right">{formatCount(cs.count)}</td>
              <td className="px-4 py-2 text-right">{sharePercent(cs.count, total)}%</td>
              <td className="px-4 py-2 text-right">{cs.count >= 10 ? formatDollars(averageLoan(cs)) : "Too few"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MetroAreaPage({ metro, origin = MARKETING_SITE_URL }: { metro: MetroArea; origin?: string }) {
  const localNotes = metroLocalNotes(metro);
  const focus = FOCUS_METRO_SLUGS.has(metro.slug);
  const cityGuide = FOCUS_CITY_PAGES[metro.slug];
  const path = metroAreaPath(metro);
  const hotMarket = hotMarketForMetroPath(path);
  const url = `${origin}${path}`;
  const s = statsFor(metro);
  const d = metroAreaData(metro).y2024;
  const faq = metroAreaFaq(metro);
  const peers = metroAreaPeers(metro);
  const table = [...peers, metro].sort((a, b) => a.rank - b.rank);
  const zips = metroAreaZips(metro);
  const housing = metroAreaHousing(metro);
  const housingCities = housing ? [...new Set(housing.zips.map((z) => z.city))] : [];
  const neighbors = nearestMetroAreas(metro);
  const state = stateCrumb(metro.states[0]);
  const crumbs: BreadcrumbItem[] = homeTrail({ name: "Markets", href: "/markets" }, ...(state.length ? state : [{ name: "Top 100 metros", href: METRO_AREA_HUB_PATH }]), { name: metroAreaPlace(metro), href: path });
  const placesNamed = zips.length ? [...new Set(zips.map((z) => z.city))] : [];
  const a = d.actions;
  const apps = a.originated.count + a.approvedNotAccepted.count + a.denied.count + a.withdrawn.count + a.incomplete.count;

  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#page`,
    url,
    name: metroAreaTitle(metro),
    description: metroAreaDescription(metro),
    inLanguage: "en-US",
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    publisher: { "@id": ORGANIZATION_ID },
    dateModified: METRO_AREA_DATA_FETCHED_ON,
    about: { "@type": "Place", name: `${metro.name} metro area` },
    audience: { "@type": "BusinessAudience", audienceType: "Licensed mortgage loan officers" },
  };
  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${url}#dataset`,
    url,
    name: `${metro.name} home mortgage originations and application outcomes, ${METRO_AREA_YEAR}`,
    description: metroAreaDataDescription(metro),
    creator: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    isBasedOn: HMDA_SOURCE_URL,
    citation: `Consumer Financial Protection Bureau and FFIEC, Home Mortgage Disclosure Act (HMDA) data, ${METRO_AREA_YEAR}, MSA/MD ${metro.code}`,
    temporalCoverage: String(METRO_AREA_YEAR),
    spatialCoverage: { "@type": "Place", name: `${metro.name} (HMDA MSA/MD ${metro.code})` },
    dateModified: METRO_AREA_DATA_FETCHED_ON,
    isAccessibleForFree: true,
    variableMeasured: ["Originated home loans", "Loan amount", "Loan type", "Loan purpose", "Application outcome"],
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(webPage) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(dataset) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />

        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <Breadcrumbs items={crumbs} tone="light" />
            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">
              Metro #{metro.rank} of 100 · {METRO_AREA_YEAR} HMDA data
            </p>
            <h1 className="mt-3 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">{focus ? `${metroAreaPlace(metro)} mortgage market: exclusive ZIP codes for loan officers` : `${metro.short} metro mortgage market for loan officers`}</h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-700">{metroAreaIntro(metro)}</p>
            <p className="mt-4 max-w-3xl text-slate-700">
              Within YPN USA, one loan officer holds each ZIP code, and Cerebro answers and qualifies that page&apos;s borrowers 24/7. Your first payment on a paid plan locks an open ZIP code.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 font-semibold">
              <a href="#zip-check" className="inline-flex min-h-12 items-center rounded-full bg-[#13254a] px-6 text-white">
                Check a {metro.short} ZIP code free
              </a>
              {cityGuide ? (
                <Link href={`/markets/${metro.slug}`} className="inline-flex min-h-12 items-center text-[#13254a] underline">
                  Read the {cityGuide} guide for loan officers
                </Link>
              ) : null}
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label={`Loans ${METRO_AREA_YEAR}`} value={formatCount(s.originations)} note={`${formatCount(apps)} applications`} />
              <Stat label="Average loan" value={formatDollars(s.avgLoan)} note={`purchase ${formatDollars(s.avgPurchaseLoan)}`} />
              <Stat label="Home purchase share" value={`${s.purchaseShare}%`} note={`cash-out ${s.cashOutShare}%`} />
              <Stat label="Denial rate" value={`${s.denialRate}%`} note={`of decided applications`} />
            </div>
            <div id="zip-check" className="mt-8 max-w-xl scroll-mt-24">
              <p className="mb-3 text-base font-semibold text-[#13254a]">Is your {metro.short} ZIP code open? See it live, free.</p>
              <TerritoryClaim source={`metro_area_${metro.slug}`} statusOnly />
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">What stands out in {metro.short}</h2>
            <p className="mt-3 text-slate-700">Where this market sits among the 100 metro areas, on the measures where it is furthest from typical.</p>
            <ul className="mt-6 space-y-3 text-slate-800">
              {metroAreaFindings(metro).map((line) => (
                <li key={line} className="rounded-xl border border-slate-200 p-4">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="pb-12">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-3">
            <Breakdown
              caption="Originated loans by type"
              unit="Loan type"
              total={s.originations}
              rows={[
                ["Conventional", d.loanTypes.conventional],
                ["FHA", d.loanTypes.fha],
                ["VA", d.loanTypes.va],
                ["USDA", d.loanTypes.usda],
              ]}
            />
            <Breakdown
              caption="Originated loans by purpose"
              unit="Purpose"
              total={s.originations}
              rows={[
                ["Home purchase", d.purposes.purchase],
                ["Refinance", d.purposes.refinance],
                ["Cash-out refinance", d.purposes.cashOutRefinance],
                ["Home improvement", d.purposes.homeImprovement],
                ["Other", d.purposes.other],
              ]}
            />
            <Breakdown
              caption="What happened to applications"
              unit="Outcome"
              total={apps}
              rows={[
                ["Originated", a.originated],
                ["Approved, not accepted", a.approvedNotAccepted],
                ["Denied", a.denied],
                ["Withdrawn", a.withdrawn],
                ["Closed as incomplete", a.incomplete],
              ]}
            />
          </div>
        </section>

        {housing ? (
          <section className="border-t border-slate-200 bg-slate-50 py-12" aria-labelledby="home-values-heading">
            <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:items-start">
              <div className="min-w-0">
                <h2 id="home-values-heading" className="text-3xl font-semibold text-[#13254a]">
                  Home values in {metro.short} by ZIP code
                </h2>
                <p className="mt-3 text-slate-700">
                  The Census publishes a median home value for {housing.zips.length} ZIP codes in {new Intl.ListFormat("en-US").format(housingCities)}. The middle one is{" "}
                  {housing.middle.zip} at {homeValueLabel(housing.middle)}. They run from {homeValueLabel(housing.lowest)} in {housing.lowest.zip} to {homeValueLabel(housing.highest)} in{" "}
                  {housing.highest.zip}
                  {housing.millionShare > 0 ? `, and ${housing.millionShare}% of them are at $1 million or more` : ""}.
                </p>
                <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[320px] text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
                      <tr>
                        <th scope="col" className="px-4 py-2">ZIP code</th>
                        <th scope="col" className="px-4 py-2 text-right">Median home value</th>
                        <th scope="col" className="px-4 py-2 text-right">Household income</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ["Lowest", housing.lowest] as const,
                        ["Middle", housing.middle] as const,
                        ["Highest", housing.highest] as const,
                      ].map(([label, z]) => (
                        <tr key={label} className="border-b border-slate-100 last:border-0">
                          <th scope="row" className="px-4 py-2 font-medium">
                            <Link href={`/zip/${z.zip}`} className="text-[#13254a] underline">
                              {z.zip}
                            </Link>{" "}
                            {z.city} <span className="text-slate-600">({label.toLowerCase()})</span>
                          </th>
                          <td className="px-4 py-2 text-right">{homeValueLabel(z)}</td>
                          <td className="px-4 py-2 text-right">{z.income ? formatDollars(z.income) : "Not published"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-slate-600">{MARKET_LABEL}</p>
              </div>
              <div className="min-w-0">
                <h2 className="text-3xl font-semibold text-[#13254a]">What a payment looks like in {metro.short}</h2>
                <p className="mb-5 mt-3 text-slate-700">Opens on the middle ZIP code&apos;s home value. Change any number to match the borrower in front of you.</p>
                <div className="mb-5 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[320px] text-left text-sm">
                    <caption className="bg-slate-50 px-4 py-3 text-left font-semibold text-[#13254a]">
                      Example: the middle {metro.short} home value, {homeValueLabel(housing.middle)}
                    </caption>
                    <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
                      <tr>
                        <th scope="col" className="px-4 py-2">Down payment</th>
                        <th scope="col" className="px-4 py-2 text-right">Loan amount</th>
                        <th scope="col" className="px-4 py-2 text-right">Est. monthly payment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[5, 10, 20].map((pct) => {
                        const homePrice = housing.middle.homeValue;
                        const downPayment = (homePrice * pct) / 100;
                        return (
                          <tr key={pct} className="border-b border-slate-100 last:border-0">
                            <th scope="row" className="px-4 py-2 font-medium">{pct}% ({formatUsd(Math.round(downPayment))})</th>
                            <td className="px-4 py-2 text-right">{formatUsd(Math.round(homePrice - downPayment))}</td>
                            <td className="px-4 py-2 text-right">{formatUsd(Math.round(paymentBreakdown({ homePrice, downPayment, annualRatePct: EXAMPLE_RATE_PCT, termYears: 30 }).total))}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="mb-5 text-xs leading-relaxed text-slate-600">
                  An educational estimate: 30 years at an example {EXAMPLE_RATE_PCT}% rate, with the same example tax, insurance and mortgage insurance as the calculator below. Not a quote.
                </p>
                <MetroPaymentCalculator place={metro.short} homePrice={housing.middle.homeValue} exampleRatePct={EXAMPLE_RATE_PCT} />
              </div>
            </div>
          </section>
        ) : null}

        <section className="border-t border-slate-200 py-12">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">{metro.short} next to similar-sized metros</h2>
            {metroAreaPeerNotes(metro).map((line) => (
              <p key={line} className="mt-3 max-w-3xl text-slate-700">
                {line}
              </p>
            ))}
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-2">Metro area</th>
                    <th scope="col" className="px-4 py-2 text-right">Rank</th>
                    <th scope="col" className="px-4 py-2 text-right">Loans</th>
                    <th scope="col" className="px-4 py-2 text-right">Avg loan</th>
                    <th scope="col" className="px-4 py-2 text-right">Purchase</th>
                    <th scope="col" className="px-4 py-2 text-right">FHA + VA</th>
                    <th scope="col" className="px-4 py-2 text-right">Denied</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((m) => {
                    const ms = statsFor(m);
                    const self = m.code === metro.code;
                    return (
                      <tr key={m.code} className={`border-b border-slate-100 last:border-0 ${self ? "bg-amber-50 font-semibold" : ""}`}>
                        <th scope="row" className="px-4 py-2 font-medium">
                          {self ? (
                            m.name
                          ) : (
                            <Link href={metroAreaPath(m)} className="text-[#13254a] underline">
                              {m.name}
                            </Link>
                          )}
                        </th>
                        <td className="px-4 py-2 text-right">{m.rank}</td>
                        <td className="px-4 py-2 text-right">{formatCount(ms.originations)}</td>
                        <td className="px-4 py-2 text-right">{formatDollars(ms.avgLoan)}</td>
                        <td className="px-4 py-2 text-right">{ms.purchaseShare}%</td>
                        <td className="px-4 py-2 text-right">{Math.round((ms.fhaShare + ms.vaShare) * 10) / 10}%</td>
                        <td className="px-4 py-2 text-right">{ms.denialRate}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">Where to focus your marketing in {metro.short}</h2>
            <div className="mt-8 grid gap-4 lg:grid-cols-3">
              {metroAreaPlays(metro).map((p) => (
                <div key={p.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="font-semibold text-[#13254a]">{p.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{p.body}</p>
                </div>
              ))}
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#13254a]">
              {metroReportLinks(metro).map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="py-12">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
            <div>
              <h2 className="text-3xl font-semibold text-[#13254a]">ZIP codes in the {metro.short} area</h2>
              <p className="mt-3 text-slate-700">{metroAreaYpnFit(metro)}</p>
              {zips.length ? (
                <>
                  <p className="mt-6 text-sm font-semibold text-slate-700">ZIP codes in {placesNamed.join(", ")}:</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {zips.map((z) => (
                      <li key={z.zip}>
                        <Link href={`/zip/${z.zip}`} className="inline-flex rounded-full border border-slate-300 px-3 py-1 text-sm text-[#13254a] hover:bg-slate-50">
                          {z.zip}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#13254a]">
                <Link href="/pricing" className="underline">
                  See plans and pricing
                </Link>
                <Link href="/cerebro" className="underline">
                  What Cerebro does
                </Link>
                {hotMarket ? (
                  <Link href={`/loan-officers/${hotMarket.slug}`} className="underline">
                    {hotMarket.city} loan growth, {HOT_MARKET_PREV_YEAR} to {HOT_MARKET_YEAR}
                  </Link>
                ) : null}
                {metro.countyPage && !(metro.countyPage in CONSOLIDATED) ? (
                  <Link href={metro.countyPage} className="underline">
                    {metro.short} county-level data
                  </Link>
                ) : null}
              </p>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <p className="text-slate-800">The ZIP code checker is at the top of this page. It shows live whether a {metro.short} ZIP code is open or locked.</p>
              <a href="#zip-check" className="mt-4 inline-flex min-h-12 items-center rounded-full bg-emerald-700 px-6 font-bold text-white hover:bg-emerald-800">
                Check a {metro.short} ZIP code
              </a>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 py-12" aria-labelledby="neighbors-heading">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 id="neighbors-heading" className="text-3xl font-semibold text-[#13254a]">
              Closest metro markets to {metro.short}
            </h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {neighbors.map(({ metro: n, miles }) => (
                <li key={n.code} className="rounded-2xl border border-slate-200 p-4 text-sm text-slate-700">
                  <Link href={metroAreaPath(n)} className="text-base font-semibold text-[#13254a] underline">
                    {n.short} mortgage market
                  </Link>
                  <p className="mt-1">
                    About {miles} miles away. {formatCount(statsFor(n).originations)} loans in {METRO_AREA_YEAR}, averaging {formatDollars(statsFor(n).avgLoan)}.
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm font-semibold">
              <Link href={METRO_AREA_HUB_PATH} className="text-[#13254a] underline">
                All {METRO_AREAS.length} metro markets
              </Link>
              {state.map((s) => (
                <Link key={s.href} href={s.href} className="ml-6 text-[#13254a] underline">
                  {s.name} mortgage markets
                </Link>
              ))}
            </p>
          </div>
        </section>

        {localNotes.length ? (
          <section className="border-t border-slate-200 py-12" aria-labelledby="local-notes-heading">
            <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
              <h2 id="local-notes-heading" className="text-3xl font-semibold text-[#13254a]">
                What loan officers in {metro.short} deal with
              </h2>
              <div className="mt-4 space-y-4 text-lg leading-relaxed text-slate-700">
                {localNotes.map((p) => (
                  <p key={p.slice(0, 32)}>{p}</p>
                ))}
              </div>
            </div>
          </section>
        ) : null}
        <section className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">FAQ</h2>
            <div className="mt-8 space-y-4">
              {faq.map((item) => (
                <details key={item.q} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <summary className="cursor-pointer font-semibold">{item.q}</summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="py-10">
          <div className="mx-auto w-full max-w-4xl px-4 text-sm leading-relaxed text-slate-700 sm:px-6">
            <h2 className="text-2xl font-semibold text-[#13254a]">Source and method</h2>
            <p className="mt-3">
              Public Home Mortgage Disclosure Act data from the CFPB and FFIEC (
              <a href={HMDA_SOURCE_URL} className="font-semibold text-[#13254a] underline" rel="noopener">
                HMDA Data Browser
              </a>
              ), {METRO_AREA_YEAR}, for HMDA metro area {metro.code}, all reporting lenders. Medians and places compare the{" "}
              <Link href={METRO_AREA_HUB_PATH} className="font-semibold text-[#13254a] underline">
                {METRO_AREAS.length} metro areas
              </Link>{" "}
              with the most {METRO_AREA_YEAR} HMDA records. Loan amounts are reported to the middle of a $10,000 range. This page describes market activity; it
              does not rank lenders or quote rates. YPN USA is a marketing technology company, not a lender. Retrieved {METRO_AREA_DATA_FETCHED_ON}.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
