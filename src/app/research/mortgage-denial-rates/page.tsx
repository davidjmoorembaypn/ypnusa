import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { AuthorReviewerCard } from "@/components/seo/author-reviewer-card";
import { ShareAndEmbed } from "@/components/embed/share-and-embed";
import { CopyCitation } from "@/components/reports/copy-citation";
import { HMDA_SOURCE_URL } from "@/content/market-report";
import {
  DENIAL_EMBED_PATH,
  DENIAL_REPORT_CSV_PATH,
  DENIAL_REPORT_PATH,
  DENIAL_REPORT_PUBLISHED,
  METRO_DENIAL_ROWS,
  OUTCOMES_FETCHED_ON,
  OUTCOME_PREV_YEAR,
  OUTCOME_YEAR,
  biggestMoves,
  denialReportCitations,
  denialSummary,
  formatPoints,
} from "@/lib/metro-outcomes";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { FOUNDER_ID, ORGANIZATION_ID, jsonLdScript, marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";

const HEADLINE = `Mortgage denial rates in 100 metro areas, ${OUTCOME_YEAR}`;

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({
    title: `Mortgage Denial Rates by Metro Area, ${OUTCOME_YEAR} Data | YPN USA`,
    description: `Home purchase denial rates for the 100 busiest US metro areas, ${OUTCOME_YEAR} vs ${OUTCOME_PREV_YEAR}, from public HMDA data. Free table, CSV download and method.`,
    path: DENIAL_REPORT_PATH,
    absoluteTitle: true,
  });
}

const n = (value: number) => value.toLocaleString("en-US");
const pct = (value: number) => `${value.toFixed(1)}%`;
const H2 = "text-2xl font-semibold text-[#13254a] lg:text-3xl";
const TH = "px-4 py-3";
const TD = "px-4 py-2 text-right";
const LINK = "font-semibold text-[#13254a] underline";

export default function MortgageDenialRatesPage() {
  const s = denialSummary();
  const url = `${MARKETING_SITE_URL}${DENIAL_REPORT_PATH}`;
  const citations = denialReportCitations(url);
  const highest = METRO_DENIAL_ROWS[0];
  const lowest = METRO_DENIAL_ROWS[METRO_DENIAL_ROWS.length - 1];
  const moves = [
    { title: "Rose the most", rows: biggestMoves("up", 5) },
    { title: "Fell the most", rows: biggestMoves("down", 5) },
  ];

  const report = {
    "@context": "https://schema.org",
    "@type": "Report",
    "@id": `${url}#report`,
    headline: HEADLINE,
    name: HEADLINE,
    url,
    mainEntityOfPage: url,
    datePublished: DENIAL_REPORT_PUBLISHED,
    dateModified: DENIAL_REPORT_PUBLISHED,
    inLanguage: "en-US",
    author: { "@id": FOUNDER_ID },
    publisher: { "@id": ORGANIZATION_ID },
    isBasedOn: HMDA_SOURCE_URL,
  };
  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${url}#dataset`,
    name: `Home loan application outcomes for 100 US metro areas, ${OUTCOME_PREV_YEAR}-${OUTCOME_YEAR}`,
    description:
      "Originated, approved but not accepted, denied, withdrawn and incomplete home loan applications, with denial rates, for the 100 busiest US metro areas. Home purchase loans and all loans. YPN USA analysis of public HMDA data.",
    url,
    creator: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    isBasedOn: HMDA_SOURCE_URL,
    temporalCoverage: `${OUTCOME_PREV_YEAR}/${OUTCOME_YEAR}`,
    spatialCoverage: { "@type": "Country", name: "United States" },
    dateModified: OUTCOMES_FETCHED_ON,
    isAccessibleForFree: true,
    variableMeasured: ["Originated loans", "Denied applications", "Denial rate"],
    distribution: { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${MARKETING_SITE_URL}${DENIAL_REPORT_CSV_PATH}` },
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(report) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(dataset) }} />

        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
            <Breadcrumbs items={homeTrail({ name: "Research", href: "/research" }, { name: "Mortgage denial rates", href: DENIAL_REPORT_PATH })} tone="light" />
            <h1 className="mt-6 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">{HEADLINE}</h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed text-slate-700">
              Lenders turned down {pct(s.purchaseRate)} of the home purchase applications they decided in the {s.metros} busiest US metro areas in {OUTCOME_YEAR},
              compared with {pct(s.purchaseRatePrev)} in {OUTCOME_PREV_YEAR}. The rate ran from {pct(lowest.purchaseRate)} in {lowest.short} to {pct(highest.purchaseRate)} in{" "}
              {highest.short}.
            </p>
            <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["Home purchase denial rate", pct(s.purchaseRate), `${pct(s.purchaseRatePrev)} in ${OUTCOME_PREV_YEAR}`],
                  ["All home loans denial rate", pct(s.allRate), `${pct(s.allRatePrev)} in ${OUTCOME_PREV_YEAR}, refinances and home equity included`],
                  ["Purchase applications denied", n(s.purchaseDenied), `of ${n(s.purchaseDecided)} decided in ${OUTCOME_YEAR}`],
                  ["Metro areas where it rose", `${s.rose} of ${s.metros}`, `fell in ${s.fell}${s.same ? `, unchanged in ${s.same}` : ""}`],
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
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
            <h2 className={H2}>Where the home purchase denial rate moved most</h2>
            <p className="mt-3 max-w-3xl text-slate-700">Change from {OUTCOME_PREV_YEAR} to {OUTCOME_YEAR}, in percentage points.</p>
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {moves.map(({ title, rows }) => (
                <div key={title} className="rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-[#13254a]">{title}</h3>
                  <ul className="mt-3 space-y-2 text-sm">
                    {rows.map((row) => (
                      <li key={row.code} className="flex justify-between gap-4">
                        <Link href={row.path} className="text-[#13254a] underline">{row.name}</Link>
                        <span className="whitespace-nowrap">
                          {pct(row.purchaseRatePrev)} to {pct(row.purchaseRate)} <strong>({formatPoints(row.purchaseChange)})</strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200 py-12">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className={H2}>All {s.metros} metro areas, highest to lowest</h2>
            <p className="mt-3 max-w-3xl text-slate-700">
              Ranked by the {OUTCOME_YEAR} home purchase denial rate. Each name opens that market&apos;s loan mix, loan sizes and trends.{" "}
              <a href={DENIAL_REPORT_CSV_PATH} download className={LINK}>
                Download the full data (CSV)
              </a>
            </p>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[56rem] text-left text-sm">
                <caption className="sr-only">
                  Mortgage denial rates for {s.metros} metro areas, {OUTCOME_YEAR} and {OUTCOME_PREV_YEAR}
                </caption>
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th scope="col" className={TH}>#</th>
                    <th scope="col" className={TH}>Metro area</th>
                    <th scope="col" className={`${TH} text-right`}>Purchase {OUTCOME_YEAR}</th>
                    <th scope="col" className={`${TH} text-right`}>Purchase {OUTCOME_PREV_YEAR}</th>
                    <th scope="col" className={`${TH} text-right`}>Change (pts)</th>
                    <th scope="col" className={`${TH} text-right`}>All loans {OUTCOME_YEAR}</th>
                    <th scope="col" className={`${TH} text-right`}>Purchase applications decided</th>
                  </tr>
                </thead>
                <tbody>
                  {METRO_DENIAL_ROWS.map((row) => (
                    <tr key={row.code} className="border-t border-slate-200">
                      <td className="px-4 py-2">{row.rank}</td>
                      <th scope="row" className="px-4 py-2 font-medium">
                        <Link href={row.path} prefetch={false} className="text-[#13254a] underline">{row.name}</Link>
                      </th>
                      <td className={`${TD} font-semibold`}>{pct(row.purchaseRate)}</td>
                      <td className={TD}>{pct(row.purchaseRatePrev)}</td>
                      <td className={TD}>{formatPoints(row.purchaseChange)}</td>
                      <td className={TD}>{pct(row.allRate)}</td>
                      <td className={TD}>{n(row.purchaseDecided)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <ShareAndEmbed
          path={DENIAL_REPORT_PATH}
          shareTitle={HEADLINE}
          embed={{
            path: DENIAL_EMBED_PATH,
            title: "Mortgage denial rate lookup",
            height: 480,
            text: `Readers pick one of ${s.metros} metro areas and see its denial rate, the change in a year and where it ranks. Works in WordPress, Wix, Squarespace or any HTML page.`,
            creditText: "Mortgage denial rates by metro area, by YPN USA",
          }}
        />

        <section className="border-t border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-4xl px-4 text-sm leading-relaxed text-slate-700 sm:px-6">
            <h2 className={H2}>Source and method</h2>
            <p className="mt-4">
              Counts come from public Home Mortgage Disclosure Act (HMDA) data published by the CFPB and FFIEC, through the{" "}
              <a href={HMDA_SOURCE_URL} className={LINK} rel="noopener">HMDA Data Browser</a>, retrieved {OUTCOMES_FETCHED_ON}. The {s.metros} metro areas are the ones with the most
              HMDA records in {OUTCOME_PREV_YEAR}. Large metro areas such as Los Angeles and Miami are reported in parts, called metropolitan divisions, and are
              shown that way here.
            </p>
            <p className="mt-3">
              The denial rate is applications denied divided by applications a lender decided: loans made, applications approved but not accepted, and applications
              denied. Withdrawn and incomplete applications are left out because no decision was made. They are in the CSV, so you can work out the rate another way.
            </p>
            <p className="mt-3">
              Home purchase includes second homes, investment properties and second loans taken out with a first mortgage. &ldquo;All loans&rdquo; adds refinances, home
              improvement loans and home equity lines, which are denied more often. The combined figures cover these {s.metros} metro areas, not the whole country.
            </p>
            <p className="mt-3">
              A higher rate does not mean lenders there are stricter. Income, debt, credit, loan type and property type all differ from place to place, and HMDA&apos;s
              public counts do not adjust for them. Some small lenders do not report. These figures describe past applications and do not predict anyone&apos;s result.
              YPN USA is marketing technology only, and this page is not a commitment to lend.
            </p>
            <h3 className="mt-8 text-lg font-semibold text-[#13254a]">Quote or chart this data</h3>
            <p className="mt-2">You are welcome to use any of it. Please credit YPN USA and link to this page so readers can check the source.</p>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <CopyCitation label="Plain text" text={citations.text} />
              <CopyCitation label="HTML link" text={citations.html} />
            </div>
            <p className="mt-6">
              Related: <Link href="/markets/metro" className={LINK}>100 metro market pages</Link>,{" "}
              <Link href="/research" className={LINK}>Central Valley market report</Link>, the{" "}
              <Link href="/research/central-valley-housing-monitor" className={LINK}>Central Valley housing monitor</Link> and the{" "}
              <Link href="/blog/hmda-data-guide-for-loan-officers" className={LINK}>HMDA data guide for loan officers</Link>.
            </p>
          </div>
        </section>
        <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <AuthorReviewerCard path={DENIAL_REPORT_PATH} pageName={HEADLINE} reviewed={false} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
