import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthorReviewerCard } from "@/components/seo/author-reviewer-card";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd, founderReviewedGuides, guideDate, spokeArticleJsonLd } from "@/components/territories/json-ld";
import { SourcesNote, TerritoryShell, primaryButton, textLink } from "@/components/territories/shell";
import { MARKETING_SITE_URL } from "@/lib/site";
import { marketingMetadata } from "@/lib/seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import {
  CA_CENTRAL_VALLEY,
  CA_STATE,
  SPOKE_SLUGS,
  TERRITORIES_PATH,
  cityFacts,
  cityPath,
  claimHref,
  getCity,
  indexableSpokePaths,
  pricingHref,
  spokePage,
  statePath,
  type SpokeSlug,
} from "@/lib/territories";

export const dynamicParams = false;
export const revalidate = 86400;

type Params = { state: string; city: string; spoke: string };

export function generateStaticParams(): Params[] {
  return CA_CENTRAL_VALLEY.flatMap((city) => SPOKE_SLUGS.map((spoke) => ({ state: CA_STATE.slug, city: city.slug, spoke })));
}

async function resolve(params: Promise<Params>) {
  const { state, city: citySlug, spoke } = await params;
  const city = state === CA_STATE.slug ? getCity(citySlug) : undefined;
  if (!city || !(SPOKE_SLUGS as readonly string[]).includes(spoke)) notFound();
  return spokePage(city, spoke as SpokeSlug);
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const page = await resolve(params);
  const metadata = marketingMetadata({ title: page.title, description: page.description, path: page.path, origin: MARKETING_SITE_URL });
  // A guide too close to another guide's wording is kept out of search (see indexableSpokePaths).
  return indexableSpokePaths().has(page.path) ? metadata : { ...metadata, robots: { index: false, follow: true } };
}

const dateLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export default async function TerritoryGuidePage({ params }: { params: Promise<Params> }) {
  const page = await resolve(params);
  const { city } = page;
  const facts = cityFacts(city);
  const first = facts.zips[0];
  const others = SPOKE_SLUGS.filter((spoke) => spoke !== page.spoke).map((spoke) => spokePage(city, spoke));
  // The founder's byline and "Reviewed" date go only on guides he has read.
  const reviewed = founderReviewedGuides(city.slug);
  const date = guideDate(city.slug);

  return (
    <TerritoryShell>
      <JsonLd data={spokeArticleJsonLd(page)} />
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0">
          <Breadcrumbs
            tone="light"
            items={homeTrail(
              { name: "Territories", href: TERRITORIES_PATH },
              { name: CA_STATE.name, href: statePath() },
              { name: city.city, href: cityPath(city) },
              { name: page.cardTitle, href: page.path },
            )}
            className="mb-6"
          />
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">
            {city.city}, {city.stateCode} &middot; for loan officers
          </p>
          <h1 className="mt-3 text-balance text-3xl font-semibold leading-tight sm:text-4xl">{page.h1}</h1>
          <p className="mt-3 text-sm text-slate-700">
            {page.readMinutes} min read &middot; {reviewed ? "Reviewed" : "Published"} <time dateTime={date}>{dateLabel(date)}</time>
          </p>

          <section aria-labelledby="takeaways" className="mt-8 rounded-2xl border border-slate-300 bg-[#f8fafc] p-6">
            <h2 id="takeaways" className="text-lg font-semibold">
              Key takeaways
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-800">
              {page.takeaways.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          {page.sections.slice(0, 2).map((section) => (
            <section key={section.heading} className="mt-10">
              <h2 className="text-2xl font-semibold">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 40)} className="mt-4 leading-relaxed text-slate-800">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}

          <section className="mt-10">
            <h2 className="text-2xl font-semibold">{page.table.caption}</h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[520px] text-left text-sm">
                <caption className="sr-only">{page.table.caption}</caption>
                <thead className="bg-[#f8fafc]">
                  <tr>
                    {page.table.head.map((label) => (
                      <th key={label} scope="col" className="px-4 py-3 font-semibold">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.table.rows.map((row) => (
                    <tr key={row[0]} className="border-t border-slate-200">
                      {row.map((cell, index) =>
                        index === 0 ? (
                          <th key={index} scope="row" className="px-4 py-3 font-semibold">
                            {cell}
                          </th>
                        ) : (
                          <td key={index} className="px-4 py-3">
                            {cell}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-slate-700">{page.table.note}</p>
          </section>

          {page.sections.slice(2, 4).map((section) => (
            <section key={section.heading} className="mt-10">
              <h2 className="text-2xl font-semibold">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 40)} className="mt-4 leading-relaxed text-slate-800">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}

          <section className="mt-10">
            <h2 className="text-2xl font-semibold">How Cerebro fits in, step by step</h2>
            <ol className="mt-4 space-y-4">
              {page.steps.map((step, index) => (
                <li key={step.title} className="flex gap-4 rounded-2xl border border-slate-200 p-4">
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0f172a] text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm text-slate-800">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {page.sections.slice(4).map((section) => (
            <section key={section.heading} className="mt-10">
              <h2 className="text-2xl font-semibold">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 40)} className="mt-4 leading-relaxed text-slate-800">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}

          <section className="mt-10 rounded-2xl border border-slate-300 bg-[#f8fafc] p-6">
            <h2 className="text-xl font-semibold">{page.cta.heading}</h2>
            <p className="mt-2 text-slate-800">{page.cta.text}</p>
            <ul className="mt-4 flex flex-wrap gap-3">
              {facts.zips.map((zip) => (
                <li key={zip.zip}>
                  <Link href={claimHref(zip.zip, city.slug)} className="inline-flex min-h-11 items-center rounded-full border border-slate-400 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50">
                    Check {zip.zip}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-10">
            <h2 className="text-lg font-semibold">About these figures</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{page.method}</p>
          </section>

          {reviewed ? <AuthorReviewerCard path={page.path} pageName={page.h1} pageId={`${MARKETING_SITE_URL}${page.path}#article`} pageType="Article" className="mt-10" /> : null}

          <nav aria-label={`More ${city.city} guides`} className="mt-10 border-t border-slate-200 pt-8">
            <h2 className="text-lg font-semibold">More {city.city} guides</h2>
            <ul className="mt-4 space-y-3">
              {others.map((other) => (
                <li key={other.path}>
                  <Link href={other.path} className={textLink}>
                    {other.h1}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={cityPath(city)} className={textLink}>
                  All {city.city} territories and data
                </Link>
              </li>
            </ul>
          </nav>
        </article>

        <aside aria-label={`Check a ${city.city} ZIP code`} className="lg:pt-16">
          <div className="rounded-2xl border border-slate-300 bg-white p-6 shadow-sm lg:sticky lg:top-24">
            <h2 className="text-lg font-semibold">{facts.zips.length > 1 ? `Hold a ${city.city} ZIP code` : `Hold ZIP code ${first.zip}`}</h2>
            <p className="mt-2 text-sm text-slate-700">
              One YPN USA loan officer per ZIP code. Checking is free and does not reserve it. It locks at the first payment on a paid plan.
            </p>
            <Link href={claimHref(first.zip, city.slug)} className={`mt-5 w-full ${primaryButton}`}>
              Check ZIP code {first.zip}
            </Link>
            <Link href={pricingHref(first.zip, city.slug)} className={`mt-3 block text-center text-sm ${textLink}`}>
              See plans from {facts.plans[0].price} a month
            </Link>
            <p className="mt-4 text-xs text-slate-600">Exclusivity applies within YPN USA. The free plan has no ZIP code lock. No results are promised.</p>
          </div>
        </aside>
      </div>
      <SourcesNote checkedOn={facts.limitsCheckedOn} />
    </TerritoryShell>
  );
}
