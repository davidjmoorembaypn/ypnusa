import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ShareAndEmbed } from "@/components/embed/share-and-embed";
import { CopyCitation } from "@/components/reports/copy-citation";
import { AuthorReviewerCard } from "@/components/seo/author-reviewer-card";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { formatChange, percentChange } from "@/content/market-report";
import {
  MONITOR_CSV_PATH,
  MONITOR_EMBED_PATH,
  MONITOR_PATH,
  MONITOR_PUBLISHED,
  PERMITS_SOURCE_URL,
  UNEMPLOYMENT_SOURCE_URL,
  formatRateChange,
  monitorCitations,
  monitorView,
  monthLabel,
  monthShort,
  yearBefore,
} from "@/lib/central-valley-monitor";
import { currentMonitor } from "@/lib/central-valley-monitor-source";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";

export const revalidate = 300;

const NAME = "Central Valley housing monitor";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({
    title: "Central Valley Housing Monitor: Permits & Jobs | YPN USA",
    description: "New homes authorized and unemployment for eight Central Valley counties, updated monthly from Census and BLS data. Free table, CSV download and embed.",
    path: MONITOR_PATH,
    absoluteTitle: true,
  });
}

const n = (value: number) => value.toLocaleString("en-US");
const H2 = "text-2xl font-semibold text-[#13254a] lg:text-3xl";
const TH = "px-4 py-3 text-right";
const TD = "px-4 py-2 text-right";
const LINK = "font-semibold text-[#13254a] underline";

export default function CentralValleyHousingMonitorPage() {
  const data = currentMonitor();
  const view = monitorView(data);
  const { total, rows, permitMonth, rateMonth, rateCompareMonth, trend } = view;
  const url = `${MARKETING_SITE_URL}${MONITOR_PATH}`;
  const year = permitMonth.slice(0, 4);
  const prevYear = String(Number(year) - 1);
  const ytdLabel = permitMonth.endsWith("-01") ? `January ${year}` : `January to ${monthLabel(permitMonth)}`;
  const ytdChange = percentChange(total.ytdPrev, total.ytd);
  const ytdText = !ytdChange ? "level with" : `${ytdChange > 0 ? "up" : "down"} ${Math.abs(ytdChange)}% from`;
  const citations = monitorCitations(url, view);
  const byRate = [...rows].sort((a, b) => a.rate - b.rate);
  const lowest = byRate[0];
  const highest = byRate[byRate.length - 1];
  const scale = Math.max(1, ...trend.map((t) => t.homes));
  const rateMonths = Object.keys(data.unemployment).sort();
  const firstMonth = Object.keys(data.permits).sort()[0];
  const missingRateNote = rateCompareMonth !== rateMonth;

  const faq = [
    {
      q: "What does a building permit count tell a loan officer?",
      a: "It is an early sign of new home supply. A permit means a local office has authorized a home. It does not mean the home is finished, for sale or financed, and some permits are never used.",
    },
    {
      q: "How often is this page updated?",
      a: "The page checks for new numbers every week. The Census Bureau publishes county permits monthly, and the Bureau of Labor Statistics publishes county unemployment monthly, a few weeks after the month ends. The month shown in each heading is the newest one available.",
    },
    {
      q: "Which counties are included?",
      a: `Eight: ${[...rows].map((r) => r.name.replace(" County", "")).sort().join(", ")}. City and ZIP code figures are not shown because these two sources do not publish both at that level.`,
    },
    {
      q: "Can I use these numbers in my own newsletter or article?",
      a: "Yes. The underlying data is public. Please credit the Census Bureau and the Bureau of Labor Statistics, and link to this page if you use our table or widget.",
    },
  ];

  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${url}#dataset`,
    name: `${NAME}: building permits and unemployment by county`,
    description:
      "Homes authorized by building permits (single-family and multifamily) and unemployment rates by month for eight counties in California's Central Valley. Summarized by YPN USA from U.S. Census Bureau and Bureau of Labor Statistics data.",
    url,
    creator: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    isBasedOn: [PERMITS_SOURCE_URL, UNEMPLOYMENT_SOURCE_URL],
    temporalCoverage: `${rateMonths[0] < firstMonth ? rateMonths[0] : firstMonth}/${permitMonth}`,
    spatialCoverage: { "@type": "Place", name: "Central Valley, California" },
    datePublished: MONITOR_PUBLISHED,
    dateModified: view.fetchedOn,
    isAccessibleForFree: true,
    variableMeasured: ["Single-family homes authorized", "Multifamily homes authorized", "Unemployment rate"],
    distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${MARKETING_SITE_URL}${MONITOR_CSV_PATH}` },
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(dataset) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />

        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <Breadcrumbs items={homeTrail({ name: "Research", href: "/research" }, { name: NAME, href: MONITOR_PATH })} tone="light" />
            <h1 className="mt-6 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">
              {NAME}, {monthLabel(permitMonth)}
            </h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-700">
              Eight Central Valley counties authorized {n(total.homes)} new homes in {monthLabel(permitMonth)}, compared with {n(total.homesYearAgo)} in{" "}
              {monthLabel(yearBefore(permitMonth))}. For {ytdLabel}, the count is {n(total.ytd)}, {ytdText} the same months of {prevYear}. Unemployment in{" "}
              {monthLabel(rateMonth)} ran from {lowest.rate.toFixed(1)}% in {lowest.name} to {highest.rate.toFixed(1)}% in {highest.name}.
            </p>
            <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  [`Homes authorized, ${monthShort(permitMonth)}`, n(total.homes), `${n(total.homesYearAgo)} a year earlier`],
                  [`Homes authorized, ${year} to date`, n(total.ytd), `${n(total.ytdPrev)} in the same months of ${prevYear}`],
                  [`Single-family, ${monthShort(permitMonth)}`, n(total.single), `${n(total.multi)} in buildings with two or more homes`],
                  [`Lowest unemployment, ${monthShort(rateMonth)}`, `${lowest.rate.toFixed(1)}%`, lowest.name],
                ] as const
              ).map(([label, value, note]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</dt>
                  <dd className="mt-1 text-2xl font-bold text-[#13254a]">{value}</dd>
                  <dd className="mt-1 text-xs text-slate-600">{note}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="py-12">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className={H2}>County by county</h2>
            <p className="mt-3 max-w-3xl text-slate-700">
              Ranked by homes authorized so far in {year}. Each county name opens its home loan report.{" "}
              <a href={MONITOR_CSV_PATH} download className={LINK}>
                Download every month (CSV)
              </a>
            </p>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[56rem] text-left text-sm">
                <caption className="sr-only">New homes authorized and unemployment in eight Central Valley counties</caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3">County</th>
                    <th scope="col" className={TH}>Homes, {monthShort(permitMonth)}</th>
                    <th scope="col" className={TH}>Homes, {monthShort(yearBefore(permitMonth))}</th>
                    <th scope="col" className={TH}>{year} to date</th>
                    <th scope="col" className={TH}>Change vs {prevYear}</th>
                    <th scope="col" className={TH}>Unemployment, {monthShort(rateMonth)}</th>
                    <th scope="col" className={TH}>
                      Change, {monthShort(yearBefore(rateCompareMonth))} to {monthShort(rateCompareMonth)} (pts)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.fips} className="border-t border-slate-200">
                      <th scope="row" className="px-4 py-2 font-medium">
                        <Link href={`/research/${row.slug}`} className="text-[#13254a] underline">{row.name}</Link>
                      </th>
                      <td className={`${TD} font-semibold`}>{n(row.homes)}</td>
                      <td className={TD}>{n(row.homesYearAgo)}</td>
                      <td className={TD}>{n(row.ytd)}</td>
                      <td className={TD}>{formatChange(percentChange(row.ytdPrev, row.ytd))}</td>
                      <td className={`${TD} font-semibold`}>{row.rate.toFixed(1)}%</td>
                      <td className={TD}>{formatRateChange(row.rateCompare, row.rateYearAgo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 max-w-3xl text-sm text-slate-600">
              A single apartment project can move one county&apos;s month a lot, so read the year-to-date column first.
              {missingRateNote ? ` The unemployment change stops at ${monthLabel(rateCompareMonth)} because no rate was published for ${monthLabel(yearBefore(rateMonth))}.` : ""}
            </p>
          </div>
        </section>

        <section className="border-t border-slate-200 py-12">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 className={H2}>New homes authorized, last 13 months</h2>
            <p className="mt-3 text-slate-700">All eight counties together.</p>
            <ol className="mt-6 space-y-2 text-sm">
              {trend.map(({ month, homes }) => (
                <li key={month} className="grid grid-cols-[5.5rem_1fr_3.5rem] items-center gap-3">
                  <span className="text-slate-700">{monthShort(month)}</span>
                  <span aria-hidden="true" className="h-4 overflow-hidden rounded bg-slate-100">
                    <span className="block h-full rounded bg-violet-700" style={{ width: `${(homes / scale) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold text-[#13254a]">{n(homes)}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-4xl px-4 text-slate-700 sm:px-6">
            <h2 className={H2}>How a loan officer can use this</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5">
              <li>Bring one county&apos;s numbers to your next builder or Realtor meeting, with the source line attached.</li>
              <li>
                Compare new supply with the loans people take there in the <Link href="/research" className={LINK}>Central Valley home loan report</Link>.
              </li>
              <li>
                Learn what federal loan data can and cannot show in the{" "}
                <Link href="/blog/hmda-data-guide-for-loan-officers" className={LINK}>HMDA data guide for loan officers</Link>.
              </li>
              <li>
                See whether <Link href="/check-zip" className={LINK}>your ZIP code is open</Link> on YPN USA. Checking is free.
              </li>
            </ul>
            <h2 className={`${H2} mt-10`}>Common questions</h2>
            <dl className="mt-4 space-y-5">
              {faq.map((item) => (
                <div key={item.q}>
                  <dt className="font-semibold text-slate-900">{item.q}</dt>
                  <dd className="mt-1">{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <ShareAndEmbed
          path={MONITOR_PATH}
          shareTitle={`${NAME}, ${monthLabel(permitMonth)}`}
          embed={{
            path: MONITOR_EMBED_PATH,
            title: "Central Valley housing monitor",
            height: 460,
            text: "Readers pick a county and see its newest permit and unemployment numbers. The widget updates by itself when new months are published.",
            creditText: "Central Valley housing monitor by YPN USA",
          }}
        />

        <section className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-4xl px-4 text-sm leading-relaxed text-slate-700 sm:px-6">
            <h2 className={H2}>Source and method</h2>
            <p className="mt-4">
              New homes are housing units authorized by building permits, from the U.S. Census Bureau&apos;s{" "}
              <a href={PERMITS_SOURCE_URL} className={LINK} rel="noopener">Building Permits Survey</a> monthly county files. Single-family means one-unit buildings. The Census Bureau can revise
              a month after it first comes out, so a figure here may differ slightly from a later table.
            </p>
            <p className="mt-3">
              Unemployment rates come from the Bureau of Labor Statistics{" "}
              <a href={UNEMPLOYMENT_SOURCE_URL} className={LINK} rel="noopener">Local Area Unemployment Statistics</a>. They are not seasonally adjusted, so compare a month with the same month
              a year earlier. Farm work makes Central Valley rates move with the seasons. Data retrieved {view.fetchedOn}.
            </p>
            <p className="mt-3">
              This page describes past activity. It does not predict prices, rates or loan volume. YPN USA is marketing technology only, and this page is not a commitment to lend.
            </p>
            <h3 className="mt-8 text-lg font-semibold text-[#13254a]">Cite this page</h3>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <CopyCitation label="Plain text" text={citations.text} />
              <CopyCitation label="HTML link" text={citations.html} />
            </div>
          </div>
        </section>
        <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <AuthorReviewerCard path={MONITOR_PATH} pageName={NAME} reviewed={false} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
