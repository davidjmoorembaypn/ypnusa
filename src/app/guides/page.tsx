import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { LIFE_EVENT_GUIDES, lifeEventGuidePath } from "@/content/life-event-mortgages";
import { PROBATE_H1, PROBATE_PATH } from "@/content/probate-guide";
import { jsonLdScript, marketingMetadata } from "@/lib/seo";
import { marketingUrl } from "@/lib/site";

const DESCRIPTION = "Plain-English mortgage guides for life's big changes: an inherited home or probate, divorce, marriage, a growing family, a job move or retirement.";

export const metadata: Metadata = marketingMetadata({ title: "Mortgage Guides for Homeowners, Heirs and Families", description: DESCRIPTION, path: "/guides" });

const GUIDES = [
  { href: PROBATE_PATH, title: PROBATE_H1, text: "What happens to the loan when an owner dies, how an heir can keep, buy or sell the home, and what to do when siblings disagree." },
  ...LIFE_EVENT_GUIDES.map((guide) => ({ href: lifeEventGuidePath(guide), title: guide.title, text: guide.description })),
];

export default function GuidesPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Mortgage guides",
    description: DESCRIPTION,
    url: marketingUrl("/guides"),
    hasPart: GUIDES.map((guide) => ({ "@type": "Article", name: guide.title, url: marketingUrl(guide.href) })),
  };
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader tone="light" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <main id="main-content" className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
        <Breadcrumbs tone="light" items={[{ name: "Home", href: "/" }, { name: "Guides", href: "/guides" }]} />
        <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-5xl">Mortgage guides for life&rsquo;s big changes</h1>
        <p className="mt-5 text-lg leading-8 text-slate-700">Clear answers for homeowners, heirs and families, with links to the rules behind them.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {GUIDES.map((guide) => (
            <li key={guide.href} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-semibold"><Link href={guide.href} className="text-violet-800 underline">{guide.title}</Link></h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">{guide.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-slate-700">
          Loan officer? Your guides are <Link href="/topics" className="font-semibold text-violet-800 underline">organized by topic here</Link>.
        </p>
        <p className="mt-8 text-xs leading-5 text-slate-700">Educational information only, not legal, tax or financial advice, and not a commitment to lend. YPN USA is a marketing technology platform, not a lender.</p>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
