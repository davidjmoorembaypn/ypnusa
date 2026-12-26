import type { Metadata } from "next";
import Link from "next/link";
import { NextStepBlock } from "@/components/next-step";
import { ZIP_STEP } from "@/lib/cta/next-steps";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd, collectionJsonLd } from "@/components/territories/json-ld";
import { SourcesNote, TerritoryShell, h2, primaryButton, textLink, wrap } from "@/components/territories/shell";
import { LATEST_YEAR, PREVIOUS_YEAR } from "@/content/market-report";
import { marketingMetadata } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";
import { CA_CENTRAL_VALLEY, CA_STATE, TERRITORIES_PATH, cityPage, cityPath, statePath, tokens } from "@/lib/territories";

const TITLE = "California Loan Officer Territories: Central Valley";
const DESCRIPTION =
  "California's Central Valley for loan officers: loan counts, loan types and limits for eleven markets from Stockton to Bakersfield, with ZIP code checks.";

export const dynamicParams = false;
export const revalidate = 86400;

export function generateStaticParams() {
  return [{ state: CA_STATE.slug }];
}

export async function generateMetadata({ params }: { params: Promise<{ state: string }> }): Promise<Metadata> {
  const { state } = await params;
  if (state !== CA_STATE.slug) notFound();
  return marketingMetadata({ title: TITLE, description: DESCRIPTION, path: statePath(), origin: MARKETING_SITE_URL });
}

export default async function StateTerritoriesPage({ params }: { params: Promise<{ state: string }> }) {
  const { state } = await params;
  if (state !== CA_STATE.slug) notFound();
  const pages = CA_CENTRAL_VALLEY.map((city) => cityPage(city));
  const [featured, ...rest] = pages;
  const rows = pages.map((page) => ({ page, t: tokens(page.facts) }));
  return (
    <TerritoryShell>
      <JsonLd data={collectionJsonLd({ path: statePath(), name: TITLE, description: DESCRIPTION, parts: pages.map((page) => ({ name: page.h1, path: page.path })) })} />
      <section className="border-b border-slate-200 bg-[#f8fafc] py-14">
        <div className={wrap}>
          <Breadcrumbs tone="light" items={homeTrail({ name: "Territories", href: TERRITORIES_PATH }, { name: CA_STATE.name, href: statePath() })} className="mb-6" />
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">For California mortgage loan officers</p>
          <h1 className="mt-3 max-w-3xl text-balance text-3xl font-semibold leading-tight sm:text-5xl">California loan officer territories: the Central Valley</h1>
          <p className="mt-5 max-w-3xl text-lg text-slate-700">
            Eleven Central Valley markets, compared with the same federal data. Every county here closed more home loans in {LATEST_YEAR} than in{" "}
            {PREVIOUS_YEAR}, but they are not the same business: FHA carries more than a quarter of loans in Tulare, Kern and Merced counties, and
            conventional loans dominate in San Joaquin County, nearest the Bay Area.
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className={wrap}>
          <h2 className={h2}>The market at a glance</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">Central Valley markets compared, {LATEST_YEAR} county loan data</caption>
              <thead className="bg-[#f8fafc] text-[#0f172a]">
                <tr>
                  {["City", "County", `Loans closed, ${LATEST_YEAR}`, "Avg purchase loan", "FHA", "VA", "FHA limit"].map((label) => (
                    <th key={label} scope="col" className="px-4 py-3 font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ page, t }) => (
                  <tr key={page.path} className="border-t border-slate-200">
                    <th scope="row" className="px-4 py-3 font-semibold">
                      <Link href={page.path} className="underline underline-offset-2">
                        {page.facts.city.city}
                      </Link>
                    </th>
                    <td className="px-4 py-3">{page.facts.city.county}</td>
                    <td className="px-4 py-3">{t.total24}</td>
                    <td className="px-4 py-3">{t.purchaseAvg}</td>
                    <td className="px-4 py-3">{t.fhaPct}%</td>
                    <td className="px-4 py-3">{t.vaPct}%</td>
                    <td className="px-4 py-3">{t.fhaLimit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-slate-700">
            Loan figures are for the whole county, so Clovis and Kingsburg both show Fresno County. FHA limits are for one unit in {rows[0].t.limitYear}.
          </p>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-[#f8fafc] py-14">
        <div className={wrap}>
          <h2 className={h2}>Start with {featured.facts.city.city}</h2>
          <div className="mt-6 rounded-2xl border border-slate-300 bg-white p-6">
            <h3 className="text-xl font-semibold">
              <Link href={featured.path} className="hover:underline">
                {featured.facts.city.city}, {featured.facts.city.stateCode}
              </Link>
            </h3>
            <p className="mt-3 max-w-3xl text-slate-700">{featured.intro}</p>
            <Link href={featured.path} className={`mt-5 ${primaryButton}`}>
              {featured.facts.city.city} territories and data
            </Link>
          </div>
          <h2 className={`mt-12 ${h2}`}>The other markets</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((page) => (
              <li key={page.path} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-lg font-semibold">
                  <Link href={cityPath(page.facts.city)} className="hover:underline">
                    {page.facts.city.city}, {page.facts.city.stateCode}
                  </Link>
                </h3>
                <p className="mt-2 text-sm text-slate-700">{page.facts.city.cardBlurb}</p>
                <Link href={cityPath(page.facts.city)} className={`mt-4 inline-block text-sm ${textLink}`}>
                  {page.facts.city.city} territories and data
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-sm text-slate-700">
            For the full county tables, see the{" "}
            <Link href="/research" className={textLink}>
              Central Valley loan data report
            </Link>
            .
          </p>
        </div>
      </section>
      <section className="pb-14">
        <div className={wrap}>
          <NextStepBlock step={ZIP_STEP} source="territories_state" />
        </div>
      </section>
      <SourcesNote checkedOn={featured.facts.limitsCheckedOn} />
    </TerritoryShell>
  );
}
