import Link from "next/link";
import { nearbyMarketLinks } from "@/lib/seo/contextual-links";
import { LOAN_OFFICER_MARKETS } from "@/content/hot-markets";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { TerritoryClaim } from "@/components/territory-claim";
import { OpenAssistantButton } from "@/components/assistant/open-assistant-button";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/seo/breadcrumbs";
import { PUBLIC_PRICING_TIERS } from "@/lib/pricing";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript, monthlyOfferPriceSpecification } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { MARKETING_SITE_URL } from "@/lib/site";
import { borrowerPathFor } from "@/lib/audience-links";
import { MLO_MARKETS, marketFaq, type MloMarket } from "@/content/mlo-markets";
import { CA_CITY_MARKETS, CA_TOWN_MARKETS, MIN_TOWN_POPULATION, cityMarketFacts } from "@/content/california-city-markets";
import { MARKET_LABEL } from "@/lib/zip-market";
import {
  CA_METRO_MARKETS,
  HOT_MARKETS,
  HOT_MARKET_POOL,
  HOT_MARKET_PREV_YEAR,
  HOT_MARKET_SOURCE,
  HOT_MARKET_YEAR,
} from "@/content/hot-markets";
import { formatCount, formatDollars } from "@/content/market-report";

const signedPct = (v: number) => `${v > 0 ? "+" : ""}${v}%`;

/** Said wherever the growth figures appear, so nobody reads them as lead counts or a forecast. */
const HOT_MARKET_METHOD = `Home purchase and refinance loans (cash-out included) closed in each metro area, ${HOT_MARKET_YEAR} against ${HOT_MARKET_PREV_YEAR}. Source: ${HOT_MARKET_SOURCE}. Ranked among the ${HOT_MARKET_POOL} metro areas with the most home loans. These are past loan counts for the whole metro area, not leads, and not a forecast. Most of the growth is refinance.`;

/** City pages only: the hub links to /cerebro instead of repeating the Cerebro pitch. */
const CEREBRO_POINTS: Array<[string, string]> = [
  ["Answers borrowers 24/7", "On your local page, at any hour, in plain language."],
  ["Qualifies every inquiry", "Goal, timeline, price range and contact details, with consent."],
  ["Hands the ready ones to you", "With a summary of the conversation, never to another lender."],
  ["Works your pipeline", "Flags who needs a call, follows up by email (on its own or after your approval) and drafts local posts for your review."],
];

const HOW_ZIP_CODES_WORK: Array<[string, string]> = [
  ["Check a ZIP code", "Enter the ZIP code you work most. Checking is free and doesn't reserve it."],
  ["Pick a plan", "Pro $99, Growth $199 or Exclusive $299 a month. Each paid plan includes one ZIP code and a 15-day free trial."],
  ["It locks at your first payment", "While you hold it, no other YPN USA loan officer can claim it. Pay now or prepay 5 years to lock it today."],
  ["Borrowers reach you", "Inquiries from YPN USA pages for your ZIP code route to you, and Cerebro answers them 24/7."],
];

function offers(origin: string) {
  return PUBLIC_PRICING_TIERS.map((tier) => {
    // The advertised price (e.g. "$99"), not the legacy billed cents kept for existing subscribers.
    const price = tier.price.replace(/[^0-9.]/g, "");
    return {
      "@type": "Offer",
      name: tier.name,
      price,
      priceCurrency: "USD",
      ...(Number(price) > 0 ? { priceSpecification: monthlyOfferPriceSpecification(price) } : {}),
      url: `${origin}/pricing`,
    };
  });
}

function PlansSection() {
  return (
    <section className="py-14">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <h2 className="text-3xl font-semibold text-[#13254a]">Plans</h2>
        <p className="mt-3 text-slate-700">Every paid plan includes one ZIP code and a 15-day free trial.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PUBLIC_PRICING_TIERS.map((tier) => (
            <li
              key={tier.id}
              className={`rounded-2xl border p-5 ${tier.highlight ? "border-amber-600 ring-2 ring-amber-200" : "border-slate-200"}`}
            >
              <h3 className="font-semibold text-[#13254a]">{tier.name}</h3>
              <p className="mt-1 text-2xl font-bold">
                {tier.price}
                <span className="text-sm font-medium text-slate-600"> {tier.cadence}</span>
              </p>
              <p className="mt-2 text-sm text-slate-700">{tier.tagline}</p>
              <p className="mt-2 text-xs font-semibold text-slate-700">{tier.zipCapacityLabel}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#13254a]">
          <Link href="/pricing" className="underline">
            Compare everything each plan includes
          </Link>
          <Link href="/roi" className="underline">
            How many extra loans pay for a plan?
          </Link>
        </p>
      </div>
    </section>
  );
}

function FaqSection({ faq }: { faq: Array<{ q: string; a: string }> }) {
  return (
    <section className="border-t border-slate-200 bg-slate-50 py-14">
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
  );
}

/**
 * /loan-officers (hub of city pages and ZIP code checks) or one city page when `market` is
 * given. Server-rendered; the only client pieces are the ZIP code checker and the Cerebro
 * launcher.
 */
/** Older city pages for loan officers (migrated from WordPress), linked so none sits more than two clicks from home. */
const MORE_MARKET_LINKS: readonly { label: string; href: string }[] = [
  { label: "Dallas, TX", href: "/dallas-tx-mortgage-loan-officer" },
  { label: "Houston, TX", href: "/houston-tx-mortgage-loan-officer" },
  { label: "Atlanta, GA", href: "/atlanta-ga-mortgage-loan-officer" },
  { label: "Tampa, FL", href: "/tampa-fl-mortgage-loan-officer" },
  { label: "Phoenix, AZ", href: "/territory/phoenix-az-mortgage-loan-officer" },
  { label: "Central Valley loan data report", href: "/research" },
  { label: "All markets we cover", href: "/markets" },
];

export function MloMarketPage({ market, origin }: { market?: MloMarket; origin: string }) {
  return market ? <MarketPage market={market} origin={origin} /> : <HubPage origin={origin} />;
}

function HubPage({ origin }: { origin: string }) {
  const url = `${origin}/loan-officers`;
  const faq = marketFaq();
  const crumbs: BreadcrumbItem[] = homeTrail({ name: "Loan officer markets", href: "/loan-officers" });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#page`,
    url,
    name: PAGE_SEO.loanOfficers.title,
    description: PAGE_SEO.loanOfficers.description,
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
    publisher: { "@id": ORGANIZATION_ID },
    audience: { "@type": "BusinessAudience", audienceType: "Licensed mortgage loan officers" },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: MLO_MARKETS.length,
      itemListElement: MLO_MARKETS.map((m, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${origin}/loan-officers/${m.slug}`,
        name: `${m.city}, ${m.stateCode} loan officers`,
      })),
    },
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />

        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:py-14">
            <div>
              <Breadcrumbs items={crumbs} tone="light" />
              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">
                For licensed mortgage loan officers
              </p>
              <h1 className="mt-3 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">
                Find your market and claim your ZIP code
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-700">
                See which ZIP codes are open in your market. Each paid plan includes one ZIP code, a local page and{" "}
                <Link href="/cerebro" className="font-semibold text-[#13254a] underline">
                  Cerebro
                </Link>{" "}
                to answer and qualify your borrowers 24/7. Checking is free.
              </p>
            </div>
            <div id="zip-check" className="rounded-3xl bg-[#13254a] p-4 text-white shadow-xl">
              <TerritoryClaim source="mlo_market_hub" />
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">How ZIP codes work</h2>
            <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_ZIP_CODES_WORK.map(([title, body], index) => (
                <li key={title} className="rounded-2xl border border-slate-200 p-5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#13254a] text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-3 font-semibold text-[#13254a]">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-sm text-slate-700">
              Exclusivity applies within YPN USA; other lenders can still market in your area. Read more about{" "}
              <Link href="/topics/exclusive-mortgage-leads" className="font-semibold text-[#13254a] underline">
                exclusive mortgage leads
              </Link>
              .
            </p>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-slate-50 py-14">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">Markets</h2>
            <p className="mt-3 text-slate-700">
              Local pages for loan officers, with more cities on the way. Don&rsquo;t see yours?{" "}
              <a href="#zip-check" className="font-semibold text-[#13254a] underline">
                Check your ZIP code
              </a>{" "}
              anyway; every US ZIP code can be checked.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MLO_MARKETS.map((m) => (
                <li key={m.slug} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h3 className="text-lg font-semibold text-[#13254a]">
                    <Link href={`/loan-officers/${m.slug}`} className="underline-offset-2 hover:underline">
                      {m.city}, {m.stateCode} loan officers
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm text-slate-700">{m.cardBlurb}</p>
                  <p className="mt-2 text-xs font-semibold text-slate-700">ZIP codes: {m.zipCodes.join(", ")}</p>
                </li>
              ))}
            </ul>
            <h3 id="fastest-growing" className="mt-12 scroll-mt-28 text-2xl font-semibold text-[#13254a]">
              {HOT_MARKETS.length} fastest-growing purchase and refinance markets
            </h3>
            <p className="mt-3 max-w-3xl text-slate-700">
              Where purchase and refinance lending grew the most from {HOT_MARKET_PREV_YEAR} to {HOT_MARKET_YEAR}, mostly on refinances.
              Each one has a page for loan officers with sample ZIP codes to check.
            </p>
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <caption className="sr-only">
                  Fastest-growing purchase and refinance markets, {HOT_MARKET_PREV_YEAR} to {HOT_MARKET_YEAR}
                </caption>
                <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-700">
                  <tr>
                    <th scope="col" className="px-4 py-3">#</th>
                    <th scope="col" className="px-4 py-3">Market</th>
                    <th scope="col" className="px-4 py-3">Growth</th>
                    <th scope="col" className="px-4 py-3">Purchase</th>
                    <th scope="col" className="px-4 py-3">Refinance</th>
                    <th scope="col" className="px-4 py-3">Loans in {HOT_MARKET_YEAR}</th>
                  </tr>
                </thead>
                <tbody>
                  {HOT_MARKETS.map((m) =>
                    m.hot ? (
                      <tr key={m.slug} className="border-t border-slate-200">
                        <td className="px-4 py-3 font-semibold text-slate-700">{m.hot.rank}</td>
                        <th scope="row" className="px-4 py-3 font-semibold">
                          <Link href={`/loan-officers/${m.slug}`} className="inline-block py-1 text-[#13254a] underline underline-offset-2">
                            {m.city}, {m.stateCode}
                          </Link>
                        </th>
                        <td className="px-4 py-3 font-bold text-emerald-800">{signedPct(m.hot.growth)}</td>
                        <td className="px-4 py-3 text-slate-800">{signedPct(m.hot.purchaseGrowth)}</td>
                        <td className="px-4 py-3 text-slate-800">{signedPct(m.hot.refiGrowth)}</td>
                        <td className="px-4 py-3 text-slate-800">{formatCount(m.hot.loansNow)}</td>
                      </tr>
                    ) : null,
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-3 max-w-3xl text-xs leading-5 text-slate-700">
              {HOT_MARKET_METHOD}{" "}
              <Link href="/markets/metro" className="font-semibold text-[#13254a] underline">
                See all 100 metro areas
              </Link>
              .
            </p>
            <h3 id="california" className="mt-12 scroll-mt-28 text-2xl font-semibold text-[#13254a]">
              California&rsquo;s Central Valley, city by city
            </h3>
            <p className="mt-3 max-w-3xl text-slate-700">
              {CA_CITY_MARKETS.length} Central Valley cities, each with its ZIP codes, Census home values and its county&rsquo;s loan
              figures. Other Valley cities have pages under{" "}
              <Link href="/territories/ca" className="font-semibold text-[#13254a] underline">
                California territories
              </Link>
              .
            </p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CA_CITY_MARKETS.map((m) => (
                <li key={m.slug} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h4 className="text-lg font-semibold text-[#13254a]">
                    <Link href={`/loan-officers/${m.slug}`} className="underline-offset-2 hover:underline">
                      {m.city}, {m.stateCode} loan officers
                    </Link>
                  </h4>
                  <p className="mt-2 text-sm text-slate-700">{m.cardBlurb}</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-10 text-lg font-semibold text-[#13254a]">Smaller Central Valley towns</h3>
            <p className="mt-3 max-w-3xl text-slate-700">
              {CA_TOWN_MARKETS.length} towns with {formatCount(MIN_TOWN_POPULATION)} or more people in their ZIP codes, each with those ZIP codes, Census home
              values and its county&rsquo;s loan figures.
            </p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CA_TOWN_MARKETS.map((m) => (
                <li key={m.slug} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h4 className="text-lg font-semibold text-[#13254a]">
                    <Link href={`/loan-officers/${m.slug}`} className="underline-offset-2 hover:underline">
                      {m.city}, {m.stateCode} loan officers
                    </Link>
                  </h4>
                  <p className="mt-2 text-sm text-slate-700">{m.cardBlurb}</p>
                </li>
              ))}
            </ul>
            <h3 className="mt-10 text-lg font-semibold text-[#13254a]">More California metro areas</h3>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {CA_METRO_MARKETS.map((m) => (
                <li key={m.slug}>
                  <Link href={`/loan-officers/${m.slug}`} className="font-semibold text-[#13254a] underline underline-offset-2">
                    {m.city}, {m.stateCode} ({signedPct(m.hot?.growth ?? 0)}, #{m.hot?.rank} of {HOT_MARKET_POOL})
                  </Link>
                </li>
              ))}
            </ul>
            <h3 className="mt-10 text-lg font-semibold text-[#13254a]">More markets</h3>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {MORE_MARKET_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="font-semibold text-[#13254a] underline underline-offset-2">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <PlansSection />
        <FaqSection faq={faq} />
      </main>
      <SiteFooter />
    </div>
  );
}

function MarketPage({ market, origin }: { market: MloMarket; origin: string }) {
  const path = `/loan-officers/${market.slug}`;
  const hot = market.hot;
  const local = cityMarketFacts(market);
  const url = `${origin}${path}`;
  const faq = marketFaq(market);
  const nearby = nearbyMarketLinks(market);
  const at = LOAN_OFFICER_MARKETS.findIndex((m) => m.slug === market.slug);
  const stepper =
    at >= 0 && LOAN_OFFICER_MARKETS.length > 2
      ? {
          prev: LOAN_OFFICER_MARKETS[(at - 1 + LOAN_OFFICER_MARKETS.length) % LOAN_OFFICER_MARKETS.length],
          next: LOAN_OFFICER_MARKETS[(at + 1) % LOAN_OFFICER_MARKETS.length],
        }
      : null;
  const crumbs: BreadcrumbItem[] = homeTrail(
    { name: "Loan officer markets", href: "/loan-officers" },
    { name: `${market.city}, ${market.stateCode}`, href: path },
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: market.title,
        description: market.description,
        about: { "@id": `${url}#service` },
        isPartOf: { "@id": `${MARKETING_SITE_URL}/#website` },
        audience: { "@type": "BusinessAudience", audienceType: "Licensed mortgage loan officers" },
      },
      {
        "@type": "Service",
        "@id": `${url}#service`,
        name: `Cerebro AI assistant and exclusive ZIP codes for loan officers in ${market.city}, ${market.stateCode}`,
        serviceType: "Mortgage loan officer marketing and lead generation software",
        provider: { "@id": ORGANIZATION_ID },
        areaServed: {
          "@type": "City",
          name: `${market.city}, ${market.stateCode}`,
          containedInPlace: { "@type": "AdministrativeArea", name: market.county ? `${market.county}, ${market.stateName}` : market.stateName },
          geo: { "@type": "GeoCoordinates", latitude: market.latitude, longitude: market.longitude },
        },
        offers: offers(origin),
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(faq)) }} />

        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:py-14">
            <div>
              <Breadcrumbs items={crumbs} tone="light" />
              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">
                {market.city} · {market.county ?? `${market.stateName} · #${market.hot?.rank} of ${HOT_MARKET_POOL} for purchase and refinance growth`}
              </p>
              <h1 className="mt-3 text-balance text-4xl font-semibold leading-tight text-[#13254a] lg:text-5xl">{market.h1}</h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-700">{market.intro}</p>
              <div className="mt-7 flex flex-wrap gap-3 text-sm font-semibold">
                <a href="#zip-check" className="rounded-full bg-[#13254a] px-6 py-3 text-white hover:bg-[#1c3566]">
                  Check your ZIP code, free
                </a>
                <OpenAssistantButton className="rounded-full border border-[#13254a] px-6 py-3 text-[#13254a] hover:bg-slate-100">
                  Talk to Cerebro
                </OpenAssistantButton>
              </div>
            </div>
            <div id="zip-check" className="rounded-3xl bg-[#13254a] p-4 text-white shadow-xl">
              <TerritoryClaim source={`mlo_market_${market.slug}`} />
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold text-[#13254a]">What Cerebro does for you</h2>
            <p className="mt-3 max-w-3xl text-slate-700">{market.whyHere}</p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CEREBRO_POINTS.map(([title, body]) => (
                <li key={title} className="rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-semibold text-[#13254a]">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{body}</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-slate-700">
              <Link href="/cerebro" className="font-semibold text-[#13254a] underline">
                See everything Cerebro does today
              </Link>
              .
            </p>
          </div>
        </section>

        {hot ? (
          <section className="border-t border-slate-200 py-14">
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
              <h2 className="text-3xl font-semibold text-[#13254a]">
                {market.city} purchase and refinance loans, {HOT_MARKET_PREV_YEAR} to {HOT_MARKET_YEAR}
              </h2>
              <p className="mt-3 max-w-3xl text-slate-700">
                {hot.rank > HOT_MARKETS.length ? (
                  <>
                    Figures for the {hot.metroName} metro area, which ranks {hot.rank} of {HOT_MARKET_POOL} large metro areas for purchase
                    and refinance growth. See the{" "}
                    <Link href="/loan-officers#fastest-growing" className="font-semibold text-[#13254a] underline">
                      {HOT_MARKETS.length} fastest-growing markets
                    </Link>
                    .
                  </>
                ) : (
                  <>
                    Figures for the {hot.metroName} metro area, {hot.rank === 1 ? "the fastest-growing" : `number ${hot.rank}`} of the{" "}
                    <Link href="/loan-officers#fastest-growing" className="font-semibold text-[#13254a] underline">
                      {HOT_MARKETS.length} fastest-growing purchase and refinance markets
                    </Link>
                    .
                  </>
                )}
              </p>
              <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Purchase and refinance loans", signedPct(hot.growth), `${formatCount(hot.loansPrev)} to ${formatCount(hot.loansNow)}`],
                  ["Purchase loans", signedPct(hot.purchaseGrowth), `${formatCount(hot.purchaseNow)} closed in ${HOT_MARKET_YEAR}`],
                  ["Refinance loans", signedPct(hot.refiGrowth), `${formatCount(hot.refiNow)} closed in ${HOT_MARKET_YEAR}, cash-out included`],
                  ["Rank", `#${hot.rank}`, `of ${HOT_MARKET_POOL} large metro areas`],
                ].map(([label, value, note]) => (
                  <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <dt className="text-sm font-semibold text-slate-700">{label}</dt>
                    <dd className="mt-1 text-3xl font-bold text-[#13254a]">{value}</dd>
                    <dd className="mt-1 text-sm text-slate-700">{note}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 max-w-3xl text-xs leading-5 text-slate-700">{HOT_MARKET_METHOD}</p>
              <p className="mt-4 text-sm">
                <Link href={hot.metroPath} className="font-semibold text-[#13254a] underline">
                  Full {HOT_MARKET_PREV_YEAR} loan data for the {hot.metroName} metro area
                </Link>
              </p>
            </div>
          </section>
        ) : null}

        {local ? (
          <section className="border-t border-slate-200 py-14">
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
              <h2 className="text-3xl font-semibold text-[#13254a]">{market.city} by the numbers</h2>
              <p className="mt-3 max-w-3xl text-slate-700">
                {local.zipRows.length === 1 ? `The ${local.town ? "town" : "city"}'s ZIP code` : `The ${local.town ? "town" : "city"}'s ${local.zipRows.length} ZIP codes`} where people live,
                most populous first, and what {local.countyName} lenders closed in {local.year}.
              </p>
              <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <caption className="sr-only">{market.city} ZIP codes: population, home value, owner share and income</caption>
                  <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-700">
                    <tr>
                      <th scope="col" className="px-4 py-3">ZIP code</th>
                      <th scope="col" className="px-4 py-3">Population</th>
                      <th scope="col" className="px-4 py-3">Median home value</th>
                      <th scope="col" className="px-4 py-3">Households that own</th>
                      <th scope="col" className="px-4 py-3">Median household income</th>
                    </tr>
                  </thead>
                  <tbody>
                    {local.zipRows.map((row) => (
                      <tr key={row.zip} className="border-t border-slate-200">
                        <th scope="row" className="px-4 py-3 font-semibold text-[#13254a]">{row.zip}</th>
                        <td className="px-4 py-3 text-slate-800">{formatCount(row.population)}</td>
                        <td className="px-4 py-3 text-slate-800">{row.homeValue === null ? "Not published" : formatDollars(row.homeValue)}</td>
                        <td className="px-4 py-3 text-slate-800">{row.ownerSharePct === null ? "Not published" : `${row.ownerSharePct}%`}</td>
                        <td className="px-4 py-3 text-slate-800">{row.income === null ? "Not published" : formatDollars(row.income)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 max-w-3xl text-xs leading-5 text-slate-700">{MARKET_LABEL}</p>
              <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  [`${local.countyName} home loans, ${local.year}`, formatCount(local.countyLoans), `${formatCount(local.countyLoansPrev)} in ${local.previousYear} (${signedPct(local.countyChangePct)})`],
                  ["Home purchases", `${local.purchaseSharePct}%`, `of the county's loans, averaging ${formatDollars(local.avgPurchaseLoan)}`],
                  ["FHA loans", `${local.fhaPct}%`, "of the county's loans"],
                  ["VA loans", `${local.vaPct}%`, "of the county's loans"],
                ].map(([label, value, note]) => (
                  <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <dt className="text-sm font-semibold text-slate-700">{label}</dt>
                    <dd className="mt-1 text-3xl font-bold text-[#13254a]">{value}</dd>
                    <dd className="mt-1 text-sm text-slate-700">{note}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 max-w-3xl text-xs leading-5 text-slate-700">
                Loan figures are for all of {local.countyName}, not {market.city} alone. They count closed loans; they are not lead
                counts or a forecast. Source: {HOT_MARKET_SOURCE}.
              </p>
              <p className="mt-4 text-sm">
                <Link href={local.countyReportPath} className="font-semibold text-[#13254a] underline">
                  Full loan report for {local.countyName}
                </Link>
              </p>
            </div>
          </section>
        ) : null}

        <section className="border-y border-slate-200 bg-slate-50 py-12">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold text-[#13254a]">
              {hot ? `Sample ${market.city}-area ZIP codes to check` : local ? `${market.city} ZIP codes to check` : `${market.city} ZIP codes loan officers claim`}
            </h2>
            <p className="mt-3 text-slate-700">
              Check any of these, or the ZIP code you work most, to see if it is still open.
              {market.nearby.length ? ` ${local ? `Also in ${local.countyName}` : "Nearby communities"}: ${market.nearby.join(", ")}.` : ""}
            </p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {market.zipCodes.map((zip) => (
                <li key={zip} className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm font-semibold">
                  {zip}
                </li>
              ))}
            </ul>
            {nearby.length ? (
              <nav aria-labelledby="nearby-markets-heading" className="mt-8">
                <h3 id="nearby-markets-heading" className="text-lg font-semibold text-[#13254a]">
                  Loan officer markets near {market.city}
                </h3>
                <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#13254a]">
                  {nearby.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="underline">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            {stepper ? (
              // Previous/next through every loan officer market, so no market page is left with few links in.
              <nav aria-label="Other loan officer markets" className="mt-5 flex flex-wrap justify-between gap-3 text-sm font-semibold text-[#13254a]">
                <Link href={`/loan-officers/${stepper.prev.slug}`} className="underline">
                  ← {stepper.prev.city}, {stepper.prev.stateCode}
                </Link>
                <Link href={`/loan-officers/${stepper.next.slug}`} className="underline">
                  {stepper.next.city}, {stepper.next.stateCode} →
                </Link>
              </nav>
            ) : null}
            <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#13254a]">
              <Link href="/claim-territory" className="underline">
                Check your ZIP code
              </Link>
              <Link href="/loan-officers" className="underline">
                All loan officer markets
              </Link>
              <Link href="/loan-types" className="underline">
                Mortgage leads by loan type
              </Link>
              <Link href="/topics/local-seo-for-loan-officers" className="underline">
                Local SEO for loan officers
              </Link>
              {borrowerPathFor(market.city, market.stateCode) ? (
                <Link href={borrowerPathFor(market.city, market.stateCode)!} className="underline">
                  Home loan help for {market.city} borrowers
                </Link>
              ) : null}
            </p>
          </div>
        </section>

        <PlansSection />
        <FaqSection faq={faq} />
      </main>
      <SiteFooter />
    </div>
  );
}
