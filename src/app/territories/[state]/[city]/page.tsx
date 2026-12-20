import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FaqAccordion } from "@/components/homepage/faq-accordion";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd, cityServiceJsonLd, faqJsonLd } from "@/components/territories/json-ld";
import { SourcesNote, TerritoryShell, h2, primaryButton, secondaryButton, textLink, wrap } from "@/components/territories/shell";
import { ZipAvailability } from "@/components/territories/zip-availability";
import { ALL_BLOG_POSTS } from "@/content/blog-all";
import { LATEST_YEAR } from "@/content/market-report";
import { TERRITORY_CITY_POSTS } from "@/content/territories/related-posts";
import { marketingMetadata } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";
import {
  CA_CENTRAL_VALLEY,
  CA_STATE,
  SPOKE_SLUGS,
  TERRITORIES_PATH,
  cityPage,
  cityPath,
  claimHref,
  getCity,
  pricingHref,
  spokePage,
  statePath,
  tokens,
} from "@/lib/territories";

export const dynamicParams = false;
export const revalidate = 86400;

type Params = { state: string; city: string };

export function generateStaticParams(): Params[] {
  return CA_CENTRAL_VALLEY.map((city) => ({ state: CA_STATE.slug, city: city.slug }));
}

async function resolve(params: Promise<Params>) {
  const { state, city: slug } = await params;
  const city = state === CA_STATE.slug ? getCity(slug) : undefined;
  if (!city) notFound();
  return cityPage(city);
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const page = await resolve(params);
  return marketingMetadata({ title: page.title, description: page.description, path: page.path, origin: MARKETING_SITE_URL });
}

/** What a shared lead vendor usually sells against what a YPN USA territory is. General terms only; no vendor is named. */
const COMPARISON: Array<[string, string, string]> = [
  ["Who else gets the borrower", "The same lead is usually sold to several lenders at once", "Borrowers from YPN USA pages for your ZIP code are routed to you alone"],
  ["What you pay for", "Each lead, or a monthly lead budget", "A fixed monthly plan"],
  ["First reply to the borrower", "Whoever calls first", "Cerebro answers at any hour, then hands you a summary"],
  ["When you change companies", "Depends on the vendor and your employer", "Borrowers Cerebro captures for you are recorded under your account and stay yours"],
  ["What is promised", "Often a lead count", "No lead count and no results are promised"],
];

export default async function CityTerritoryPage({ params }: { params: Promise<Params> }) {
  const page = await resolve(params);
  const { facts } = page;
  const { city } = facts;
  const t = tokens(facts);
  const many = facts.zips.length > 1;
  const guides = SPOKE_SLUGS.map((spoke) => spokePage(city, spoke));
  const siblings = CA_CENTRAL_VALLEY.filter((other) => other.slug !== city.slug);
  const relatedPosts = (TERRITORY_CITY_POSTS[city.slug] ?? []).flatMap((slug) => ALL_BLOG_POSTS.find((post) => post.slug === slug) ?? []);
  const first = facts.zips[0];
  const rows = facts.zips.map((zip) => ({
    zip: zip.zip,
    area: zip.area,
    value: `$${zip.medianHomeValue.toLocaleString("en-US")}`,
    owner: `${zip.ownerSharePct}%`,
    claimHref: claimHref(zip.zip, city.slug),
    pricingHref: pricingHref(zip.zip, city.slug),
  }));

  return (
    <TerritoryShell>
      <JsonLd data={[cityServiceJsonLd(page), faqJsonLd(page.faq)]} />
      <article>
        <header className="border-b border-slate-200 bg-[#f8fafc] py-12">
          <div className={wrap}>
            <Breadcrumbs
              tone="light"
              items={homeTrail({ name: "Territories", href: TERRITORIES_PATH }, { name: CA_STATE.name, href: statePath() }, { name: city.city, href: page.path })}
              className="mb-6"
            />
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">For {city.city} mortgage loan officers</p>
            <h1 className="mt-3 max-w-4xl text-balance text-3xl font-semibold leading-tight sm:text-5xl">{page.h1}</h1>
            <p className="mt-5 max-w-3xl text-lg text-slate-700">{page.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={claimHref(first.zip, city.slug)} className={primaryButton}>
                Check ZIP code {first.zip}
              </Link>
              <Link href="#zip-codes" className={secondaryButton}>
                {many ? `See all ${facts.zips.length} ${city.city} ZIP codes` : `See ${city.city}'s ZIP code`}
              </Link>
            </div>
            <dl className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {page.kpis.map((kpi) => (
                <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <dt className="text-sm text-slate-600">{kpi.label}</dt>
                  <dd className="mt-1 text-2xl font-bold">{kpi.value}</dd>
                  <dd className="mt-1 text-xs text-slate-600">{kpi.note}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        <section id="zip-codes" className="scroll-mt-24 py-14">
          <div className={wrap}>
            <h2 className={h2}>{many ? `${city.city} ZIP codes: check availability` : `${city.city}'s ZIP code: check availability`}</h2>
            <p className="mt-3 max-w-3xl text-slate-700">
              {many
                ? `These are ${city.city}'s residential ZIP codes on this page, with Census figures for each.`
                : `${city.city} has one residential ZIP code. We do not pad the list with ZIP codes from other towns.`}{" "}
              Home values are Census survey medians for 2019 to 2023, not current sale prices.
            </p>
            <div className="mt-8">
              <ZipAvailability rows={rows} city={city.city} />
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-[#f8fafc] py-14">
          <div className={`${wrap} grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]`}>
            <div>
              <h2 className={h2}>What is different about lending in {city.city}</h2>
              {page.local.map((paragraph) => (
                <p key={paragraph.slice(0, 40)} className="mt-4 leading-relaxed text-slate-800">
                  {paragraph}
                </p>
              ))}
              <p className="mt-4 text-sm text-slate-700">
                Nearby towns with their own ZIP codes:{" "}
                {city.nearby.map((name, index) => {
                  // A nearby town that has its own page here is linked, so neighbouring markets connect.
                  const neighbour = CA_CENTRAL_VALLEY.find((other) => other.city === name);
                  return (
                    <Fragment key={name}>
                      {index > 0 ? ", " : ""}
                      {neighbour ? (
                        <Link href={cityPath(neighbour)} className={textLink}>
                          {name}
                        </Link>
                      ) : (
                        name
                      )}
                    </Fragment>
                  );
                })}
                . Full county tables:{" "}
                <Link href={`/research/${city.reportSlug}`} className={textLink}>
                  {city.county} loan data report
                </Link>
                .
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-lg font-semibold">
                {city.county} in {LATEST_YEAR}
              </h3>
              <dl className="mt-4 space-y-3 text-sm">
                {[
                  ["Home loans closed", t.total24],
                  ["Home purchase loans", t.purchase24],
                  ["Conventional", `${t.convPct}%`],
                  ["FHA", `${t.fhaPct}%`],
                  ["VA", `${t.vaPct}%`],
                  ["Cash-out refinances", t.cashout24],
                  [`${t.limitYear} FHA limit, one unit`, t.fhaLimit],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-2">
                    <dt className="text-slate-700">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-slate-600">County totals from federal HMDA data. Closed loans, not leads.</p>
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className={wrap}>
            <h2 className={h2}>Shared leads compared with a YPN USA territory</h2>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">How shared lead vendors usually work, compared with a YPN USA ZIP code territory with Cerebro</caption>
                <thead className="bg-[#f8fafc]">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      <span className="sr-only">Question</span>
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Shared lead vendors, typically
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      YPN USA ZIP code territory with Cerebro
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map(([label, shared, ours]) => (
                    <tr key={label} className="border-t border-slate-200 align-top">
                      <th scope="row" className="px-4 py-3 font-semibold">
                        {label}
                      </th>
                      <td className="px-4 py-3 text-slate-700">{shared}</td>
                      <td className="px-4 py-3 font-medium">{ours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-slate-700">
              Exclusivity applies within YPN USA. Paid plans are {facts.plans.map((plan) => `${plan.name} ${plan.price}`).join(", ")} a month ({[...new Set(facts.plans.map((plan) => plan.zipCapacityLabel))].join("; ")}).
              The free plan has no ZIP code lock.{" "}
              <Link href={pricingHref(first.zip, city.slug)} className={textLink}>
                Compare the plans
              </Link>
              .
            </p>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-[#f8fafc] py-14">
          <div className={wrap}>
            <h2 className={h2}>{city.city} guides for loan officers</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {guides.map((guide) => (
                <li key={guide.path} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="text-lg font-semibold">
                    <Link href={guide.path} className="hover:underline">
                      {guide.h1}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm text-slate-700">{guide.takeaways[0]}</p>
                  <Link href={guide.path} className={`mt-3 inline-block text-sm ${textLink}`}>
                    Read: {guide.cardTitle} ({guide.readMinutes} min)
                  </Link>
                </li>
              ))}
            </ul>
            {relatedPosts.length ? (
              <>
                <h3 className="mt-12 text-lg font-semibold">More reading for {city.city} loan officers</h3>
                <ul className="mt-4 space-y-2 text-sm">
                  {relatedPosts.map((post) => (
                    <li key={post.slug}>
                      <Link href={`/blog/${post.slug}`} className={textLink}>
                        {post.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <h3 className="mt-12 text-lg font-semibold">Other Central Valley markets</h3>
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">
              {siblings.map((other) => (
                <li key={other.slug}>
                  <Link href={cityPath(other)} className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white px-4 py-2 font-semibold hover:bg-slate-50">
                    {other.city}
                  </Link>
                </li>
              ))}
              {city.slug === "visalia" ? (
                <li>
                  <Link href="/loan-officers/visalia-ca" className="inline-flex min-h-11 items-center rounded-full border border-slate-300 bg-white px-4 py-2 font-semibold hover:bg-slate-50">
                    Visalia loan officer overview
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>
        </section>

        <section className="py-14">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
            <h2 className={h2}>{city.city} questions</h2>
            <div className="mt-8">
              <FaqAccordion items={page.faq} />
            </div>
          </div>
        </section>
      </article>
      <SourcesNote checkedOn={facts.limitsCheckedOn} />
    </TerritoryShell>
  );
}
