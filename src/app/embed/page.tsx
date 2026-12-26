import type { Metadata } from "next";
import { SiloNav } from "@/components/silo-nav";
import { NextStepBlock } from "@/components/next-step";
import { CLUSTER_NEXT_STEPS } from "@/lib/cta/next-steps";
import Link from "next/link";
import { EmbedCodeModal } from "@/components/embed/embed-code-modal";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { ShareLinks } from "@/components/share/share-links";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { jsonLdScript, marketingMetadata } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { MLO_TOOLS_EMBED_PATH, MLO_TOOLS_PATH } from "@/content/mlo-tools";
import { MONITOR_EMBED_PATH, MONITOR_PATH } from "@/lib/central-valley-monitor";
import { DENIAL_EMBED_PATH, DENIAL_REPORT_PATH } from "@/lib/metro-outcomes";
import { MARKETING_SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const origin = MARKETING_SITE_URL;
  return marketingMetadata({
    ...PAGE_SEO.embed,
    absoluteTitle: true,
    path: "/embed",
    origin,
  });
}

const DATA_WIDGETS = [
  {
    path: DENIAL_EMBED_PATH,
    report: DENIAL_REPORT_PATH,
    title: "Mortgage denial rate lookup",
    height: 480,
    text: "Visitors pick one of 100 metro areas and see its home purchase denial rate, the change in a year and where it ranks. Built on public HMDA data.",
    credit: "Mortgage denial rates by metro area, by YPN USA",
  },
  {
    path: MONITOR_EMBED_PATH,
    report: MONITOR_PATH,
    title: "Central Valley housing monitor",
    height: 460,
    text: "New homes authorized and unemployment for eight California counties. It updates by itself when the Census Bureau and the Bureau of Labor Statistics publish a new month.",
    credit: "Central Valley housing monitor by YPN USA",
  },
  {
    path: MLO_TOOLS_EMBED_PATH,
    report: MLO_TOOLS_PATH,
    title: "Free official tools for loan officers",
    height: 740,
    text: "A short list of government and Google lookups that loan officers use, for a branch, class or association page.",
    credit: "Free loan officer tools list by YPN USA",
  },
] as const;

const WIDGET_NAMES: ReadonlyArray<readonly [string, string]> = [
  ["Mortgage payment calculator", "/embed/calculator"],
  ["Home equity snapshot", "/embed/equity"],
  ["AI borrower intake assistant", "/embed/intake"],
  ...DATA_WIDGETS.map((w) => [w.title, w.path] as const),
];

const BREADCRUMB_ITEMS = [
  { name: "Home", href: "/" },
  { name: "Embeddable tools", href: "/embed" },
];

export default async function EmbedLandingPage() {
  const origin = MARKETING_SITE_URL;
  const widgetList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${origin}/embed#widgets`,
    name: "Free embeddable tools for loan officers",
    numberOfItems: WIDGET_NAMES.length,
    itemListElement: WIDGET_NAMES.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, url: `${origin}${path}` })),
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(widgetList) }} />
      <div className="mx-auto max-w-3xl px-6 py-12">
        <Breadcrumbs items={BREADCRUMB_ITEMS} tone="light" />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">Free for your website</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          Embeddable tools for loan officers and realtors
        </h1>
        <p className="mt-4 text-base leading-7 text-slate-700">
          Give your visitors something useful to do on your own site. Copy one of the snippets below into
          your page (WordPress custom HTML block, Wix, Squarespace or any HTML page). All six are free.
          Each widget has a small credit line that links to YPN USA. It is marked nofollow, so it is there for your readers and not for search rankings.
        </p>

        <section className="mt-10">
          <h2 className="text-xl font-semibold">Mortgage payment calculator</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Visitors estimate a monthly payment, see their buying power and compare loan options, with your name and NMLS # on it.
            Results are illustrative only, not a rate quote.
          </p>
          <EmbedCodeModal
            origin={origin}
            path="/embed/calculator"
            height={980}
            title="Mortgage payment calculator"
            creditPath="/"
            creditText="Powered by YPN USA"
            allowBranding
            brandingParam="name"
          />
          <p className="mt-2 text-xs text-slate-600">
            <Link href="/embed/calculator" className="underline hover:text-slate-900">
              See how it looks
            </Link>
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-semibold">Home Equity Snapshot</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Visitors enter their home value and mortgage balance and see estimated equity and loan-to-value.
            Results are illustrative only.
          </p>
          <EmbedCodeModal
            origin={origin}
            path="/embed/equity"
            height={860}
            title="Home equity snapshot"
            creditPath="/tools/equity"
            creditText="Home equity calculator by YPN USA"
            allowBranding
          />
          <p className="mt-2 text-xs text-slate-600">
            {/* Loan officer page: preview the embeddable widget, not the homeowner tool page. */}
            <Link href="/embed/equity" className="underline hover:text-slate-900">
              Preview the embeddable version
            </Link>
          </p>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-semibold">AI borrower intake assistant</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            A chat assistant that answers common mortgage questions and collects a borrower&apos;s details for
            follow-up. It is informational only and does not make credit decisions.
          </p>
          <EmbedCodeModal
            origin={origin}
            path="/embed/intake"
            height={800}
            title="Mortgage borrower intake assistant"
            creditPath="/cerebro"
            creditText="Mortgage lead assistant by YPN USA"
          />
        </section>

        {DATA_WIDGETS.map((widget) => (
          <section key={widget.path} className="mt-12">
            <h2 className="text-xl font-semibold">{widget.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">{widget.text}</p>
            <EmbedCodeModal origin={origin} path={widget.path} height={widget.height} title={widget.title} creditPath={widget.report} creditText={widget.credit} />
            <p className="mt-2 text-xs text-slate-600">
              <Link href={`${widget.report}#embed`} className="underline hover:text-slate-900">
                See how it looks
              </Link>
            </p>
          </section>
        ))}

        <ShareLinks url={`${origin}/embed`} title="Free embeddable tools for loan officers" className="mt-12" />

        <p className="mt-12 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">
          Licensed professionals remain responsible for their own advertising and disclosure compliance.
          See{" "}
          <Link href="/licensing-disclosures" className="underline hover:text-slate-900">
            Licensing &amp; Disclosures
          </Link>
          . Equal Housing Opportunity.
        </p>

        <NextStepBlock step={CLUSTER_NEXT_STEPS["loan-officer-marketing"]} source="embed" tone="light" className="mt-10" />
        <SiloNav silo="growth" currentPath="/embed" tone="light" className="mt-10" />

        <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href="/pricing" className="text-violet-700 underline hover:text-violet-900">
            See plans
          </Link>
          <Link href="/tools/loan-officers" className="text-violet-700 underline hover:text-violet-900">
            More free tools
          </Link>
        </div>
      </div>
      </main>
      <SiteFooter />
    </div>
  );
}
