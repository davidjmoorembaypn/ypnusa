import Link from "next/link";
import { cityMarketPath, cityMarketsForState } from "@/content/city-markets";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TerritoryClaim } from "@/components/territory-claim";
import { HMDA_SOURCE_URL, averageLoan, formatCount, formatDollars, sharePercent } from "@/content/market-report";
import { METRO_AREA_HUB_PATH, METRO_AREA_YEAR, metroAreaPath, statsFor } from "@/content/metro-areas";
import { homeValueLabel, metroAreaHousing } from "@/lib/metro-area-housing";
import { ORGANIZATION_ID, jsonLdScript } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";
import { nearbyStateMarkets, stateCityGuides, stateLoanMix, stateMarketDescription, stateMarketFacts, stateMarketPath, stateMarketTitle, type StateMarket } from "@/lib/state-markets";
import { statePath } from "@/lib/territories";
import { MARKET_LABEL } from "@/lib/zip-market";

const H2 = "text-3xl font-semibold text-[#13254a]";
const A = "font-semibold text-[#13254a] underline";
const TAP = `${A} inline-flex min-h-11 items-center`;
const WRAP = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const NEXT_STEPS = [
  [METRO_AREA_HUB_PATH, "Top 100 metro markets"],
  ["/loan-officers", "For loan officers"],
  ["/pricing", "Plans and pricing"],
  ["/cerebro", "What Cerebro does"],
] as const;

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}

export function StateMarketPage({ state }: { state: StateMarket }) {
  const path = stateMarketPath(state);
  const url = `${MARKETING_SITE_URL}${path}`;
  const guides = stateCityGuides(state);
  const cityGuides = cityMarketsForState(state.code).filter((c) => !c.pilotNoindex);
  const mix = stateLoanMix(state);
  const count = state.metros.length;
  const page = {
    "@context": "https://schema.org",
    "@type": ["WebPage", "CollectionPage"],
    "@id": `${url}#page`,
    url,
    name: stateMarketTitle(state),
    description: stateMarketDescription(state),
    inLanguage: "en-US",
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    publisher: { "@id": ORGANIZATION_ID },
    about: { "@type": "State", name: state.name },
    audience: { "@type": "BusinessAudience", audienceType: "Licensed mortgage loan officers" },
    hasPart: [
      ...state.metros.map((m) => ({ "@type": "WebPage", name: `${m.short} mortgage market`, url: `${MARKETING_SITE_URL}${metroAreaPath(m)}` })),
      ...guides.map((g) => ({ "@type": "WebPage", name: g.label, url: `${MARKETING_SITE_URL}${g.href}` })),
    ],
  };
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(page) }} />
        <section className="border-b border-slate-200 bg-slate-50 py-12">
          <div className={`${WRAP} grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-start`}>
            <div className="min-w-0">
              <Breadcrumbs items={homeTrail({ name: "Markets", href: "/markets" }, { name: state.name, href: path })} tone="light" />
              <h1 className="mt-6 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">{state.name} mortgage markets: exclusive ZIP codes for loan officers</h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-700">
                Within YPN USA, one loan officer holds each {state.name} ZIP code. Cerebro answers and qualifies borrowers on that loan officer&apos;s page 24/7, and YPN USA never takes a share of a commission.
              </p>
              <p className="mt-3 text-slate-700">Checking a ZIP code is free. Your first payment on a paid plan locks it.</p>
            </div>
            <div id="zip-check" className="min-w-0 rounded-3xl bg-[#13254a] p-4 text-white shadow-xl">
              <TerritoryClaim source={`state_market_${state.slug}`} />
            </div>
          </div>
        </section>

        <section className="py-12" aria-labelledby="facts-heading">
          <div className={WRAP}>
            <h2 id="facts-heading" className={H2}>{state.name} in numbers</h2>
            <ul className="mt-6 grid gap-3 text-slate-800 md:grid-cols-2">
              {stateMarketFacts(state).map((line) => (
                <li key={line} className="rounded-xl border border-slate-200 p-4">{line}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-600">Home values: {MARKET_LABEL}</p>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 py-12" aria-labelledby="metros-heading">
          <div className={WRAP}>
            <h2 id="metros-heading" className={H2}>{count ? `${state.name} metro markets` : `Metro markets near ${state.name}`}</h2>
            {count ? (
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {state.metros.map((metro) => {
                  const s = statsFor(metro);
                  const housing = metroAreaHousing(metro);
                  return (
                    <li key={metro.code} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <h3 className="text-lg"><Link href={metroAreaPath(metro)} className={TAP}>{metro.short}</Link></h3>
                      <dl className="mt-2 space-y-1 text-sm text-slate-700">
                        <Figure label="Middle home value" value={housing ? homeValueLabel(housing.middle) : "Not enough data"} />
                        <Figure label={`Home loans, ${METRO_AREA_YEAR}`} value={formatCount(s.originations)} />
                        <Figure label="Conventional / FHA / VA" value={`${s.conventionalShare}% / ${s.fhaShare}% / ${s.vaShare}%`} />
                        {housing ? <Figure label="ZIP codes with a home value" value={String(housing.zips.length)} /> : null}
                      </dl>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 max-w-3xl text-slate-700">
                None of the country&apos;s 100 busiest metro mortgage markets is centered in {state.name}. You can still check any {state.name} ZIP code above.
              </p>
            )}
            {state.reachingIn.length ? (
              <p className="mt-5 text-slate-700">
                Also reaching into {state.name}:{" "}
                {state.reachingIn.map((m, i) => (
                  <span key={m.code}>
                    {i ? ", " : ""}
                    <Link href={metroAreaPath(m)} className={A}>{m.short}</Link>
                  </span>
                ))}
              </p>
            ) : null}
            {guides.length ? (
              <>
                <h3 className="mt-8 text-xl font-semibold text-[#13254a]">{state.name} city guides for loan officers</h3>
                <ul className="mt-3 flex flex-wrap gap-x-6">
                  {guides.map((g) => (
                    <li key={g.href}><Link href={g.href} className={TAP}>{g.label}</Link></li>
                  ))}
                </ul>
              </>
            ) : null}
            {state.code === "CA" ? (
              <p className="mt-2 text-slate-700">
                YPN USA is based in Dinuba, in Tulare County. See all the <Link href={statePath()} className={A}>Central Valley territory guides</Link>.
              </p>
            ) : null}
          </div>
        </section>

        {count ? (
          <section className="border-t border-slate-200 py-12" aria-labelledby="mix-heading">
            <div className={WRAP}>
              <h2 id="mix-heading" className={H2}>Loan mix {count > 1 ? `across ${count} ${state.name} metros` : `in ${state.metros[0].short}`}</h2>
              <div className="mt-6 max-w-3xl overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full min-w-[320px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-2">Loans made in {METRO_AREA_YEAR}</th>
                      <th scope="col" className="px-4 py-2 text-right">Share</th>
                      <th scope="col" className="px-4 py-2 text-right">Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mix.rows.map(([label, row]) => (
                      <tr key={label} className="border-b border-slate-100 last:border-0">
                        <th scope="row" className="px-4 py-2 font-medium">{label}</th>
                        <td className="px-4 py-2 text-right">{sharePercent(row.count, mix.originated.count)}%</td>
                        <td className="px-4 py-2 text-right">{row.count >= 10 ? formatDollars(averageLoan(row)) : "Too few"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 max-w-3xl text-sm text-slate-600">
                Adds up the metro {count > 1 ? "areas" : "area"} listed above, not the whole state. Loan type and loan purpose are two ways to count the same loans, and smaller purposes are left out.
              </p>
            </div>
          </section>
        ) : null}

        {cityGuides.length ? (
          <section className="border-t border-slate-200 py-12" aria-labelledby="city-guides-heading">
            <div className={WRAP}>
              <h2 id="city-guides-heading" className={H2}>Home loan numbers by {state.name} city</h2>
              <p className="mt-3 max-w-3xl text-slate-700">Local lending data, home values by ZIP code and down payment examples for homebuyers in these cities.</p>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
                {cityGuides.map((c) => (
                  <li key={c.slug}><Link href={cityMarketPath(c)} className={TAP}>{c.city}, {c.state} home loans</Link></li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section className="border-t border-slate-200 bg-slate-50 py-12" aria-labelledby="next-heading">
          <div className={WRAP}>
            <h2 id="next-heading" className={H2}>Nearby states and next steps</h2>
            <ul className="mt-5 flex flex-wrap gap-x-6">
              {nearbyStateMarkets(state).map((s) => (
                <li key={s.code}><Link href={stateMarketPath(s)} className={TAP}>{s.name} mortgage markets</Link></li>
              ))}
            </ul>
            <ul className="mt-2 flex flex-wrap gap-x-6">
              {NEXT_STEPS.map(([href, label]) => (
                <li key={href}><Link href={href} className={TAP}>{label}</Link></li>
              ))}
            </ul>
            <p className="mt-6 max-w-3xl text-sm leading-relaxed text-slate-600">
              Loan figures: {METRO_AREA_YEAR} Home Mortgage Disclosure Act data from the CFPB and FFIEC (<a href={HMDA_SOURCE_URL} className={A} rel="noopener">HMDA Data Browser</a>). Marketing technology only — not a
              commitment to lend. Exclusivity applies within YPN USA. Cerebro never quotes or locks rates or makes credit decisions.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
