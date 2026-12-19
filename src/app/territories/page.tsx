import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd, collectionJsonLd } from "@/components/territories/json-ld";
import { SourcesNote, TerritoryShell, h2, primaryButton, secondaryButton, textLink, wrap } from "@/components/territories/shell";
import { LATEST_YEAR } from "@/content/market-report";
import { marketingMetadata } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";
import { CA_CENTRAL_VALLEY, CA_STATE, TERRITORIES_PATH, cityPage, cityPath, statePath, tokens } from "@/lib/territories";

const TITLE = "Loan Officer ZIP Code Territories by Market";
const DESCRIPTION =
  "Exclusive ZIP code territories for licensed mortgage loan officers, starting with eleven Central Valley, California markets. Real loan data for each.";

export const revalidate = 86400;

export function generateMetadata(): Metadata {
  return marketingMetadata({ title: TITLE, description: DESCRIPTION, path: TERRITORIES_PATH, origin: MARKETING_SITE_URL });
}

const CEREBRO: Array<[string, string]> = [
  ["Answers at any hour", "Borrowers who ask a question on your YPN USA page get a plain answer, day or night."],
  ["Asks what you would ask", "Goal, timeline and price range, with consent to be contacted."],
  ["Hands the conversation to you", "With a summary, and to you only. Never to another lender."],
  ["Knows where to stop", "It never quotes or locks a rate, never makes a credit decision and never gives legal or tax advice."],
];

export default function TerritoriesHubPage() {
  const pages = CA_CENTRAL_VALLEY.map((city) => cityPage(city));
  return (
    <TerritoryShell>
      <JsonLd
        data={collectionJsonLd({
          path: TERRITORIES_PATH,
          name: TITLE,
          description: DESCRIPTION,
          parts: [{ name: `${CA_STATE.name} loan officer territories`, path: statePath() }, ...pages.map((page) => ({ name: page.h1, path: page.path }))],
        })}
      />
      <section className="border-b border-slate-200 bg-[#f8fafc] py-14">
        <div className={wrap}>
          <Breadcrumbs tone="light" items={homeTrail({ name: "Territories", href: TERRITORIES_PATH })} className="mb-6" />
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">For licensed mortgage loan officers</p>
          <h1 className="mt-3 max-w-3xl text-balance text-3xl font-semibold leading-tight sm:text-5xl">Loan officer territories: one loan officer per ZIP code</h1>
          <p className="mt-5 max-w-3xl text-lg text-slate-700">
            On YPN USA, one loan officer holds each ZIP code, and borrowers from YPN USA pages for that ZIP code are routed to that loan officer
            alone. These guides start in {CA_STATE.region}, where YPN USA is based, with real loan data for each market.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/claim-territory" className={primaryButton}>
              Check a ZIP code
            </Link>
            <Link href={statePath()} className={secondaryButton}>
              See the California markets
            </Link>
          </div>
        </div>
      </section>

      <section className="py-14">
        <div className={wrap}>
          <h2 className={h2}>California Central Valley corridor</h2>
          <p className="mt-3 max-w-3xl text-slate-700">
            Eleven markets along and near Highway 99, from Stockton to Bakersfield. Loan counts are for each city&rsquo;s county in {LATEST_YEAR}, from
            federal HMDA data. They are closed loans, not leads.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pages.map((page) => {
              const t = tokens(page.facts);
              const { city } = page.facts;
              return (
                <li key={city.slug} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="text-xl font-semibold">
                    <Link href={cityPath(city)} className="hover:underline">
                      {city.city}, {city.stateCode}
                    </Link>
                  </h3>
                  <p className="mt-1 text-sm text-slate-700">{city.cardBlurb}</p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-slate-600">{city.county} loans</dt>
                      <dd className="font-semibold">{t.total24}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600">Avg purchase loan</dt>
                      <dd className="font-semibold">{t.purchaseAvg}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600">FHA share</dt>
                      <dd className="font-semibold">{t.fhaPct}%</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600">ZIP codes listed</dt>
                      <dd className="font-semibold">{page.facts.zips.length}</dd>
                    </div>
                  </dl>
                  <Link href={cityPath(city)} className={`mt-5 ${textLink}`}>
                    {city.city} territories and data
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-[#f8fafc] py-14">
        <div className={wrap}>
          <h2 className={h2}>Cerebro, the assistant that comes with a territory</h2>
          <p className="mt-3 max-w-3xl text-slate-700">
            Cerebro is YPN USA&rsquo;s AI assistant. This is what it does today for a loan officer who holds a ZIP code.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CEREBRO.map(([title, text]) => (
              <li key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-slate-700">{text}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link href="/cerebro" className={textLink}>
              How Cerebro works
            </Link>
            <Link href="/pricing" className={textLink}>
              Plans and what each includes
            </Link>
            <Link href="/research" className={textLink}>
              Central Valley loan data report
            </Link>
            <Link href="/loan-officers" className={textLink}>
              Markets in other states
            </Link>
          </p>
        </div>
      </section>
      <SourcesNote />
    </TerritoryShell>
  );
}
