import Link from "next/link";
import type { ReactNode } from "react";
import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import { NextStepBlock } from "@/components/next-step";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { SiloNav } from "@/components/silo-nav";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import type { CalculatorPageContent } from "@/content/niche-calculators";
import { borrowerStep } from "@/lib/cta/next-steps";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript } from "@/lib/seo";
import { marketingUrl } from "@/lib/site";

const LINK = "font-semibold text-violet-700 underline underline-offset-2 hover:text-violet-900";

/** The page around a borrower calculator. A homeowner page: it ends at the borrower intake, never at plans. */
export function CalculatorPage({ content, children }: { content: CalculatorPageContent; children: ReactNode }) {
  const url = marketingUrl(content.path);
  const app = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${url}#calculator`,
    name: content.name,
    url,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    isAccessibleForFree: true,
    description: content.description,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    publisher: { "@id": ORGANIZATION_ID },
  };
  return (
    <div className="flex min-h-full flex-col bg-white text-slate-900">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(app) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(faqJsonLd(content.faqs)) }} />
        <section className="bg-slate-50">
          <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <Breadcrumbs
              tone="light"
              items={[{ name: "Home", href: "/" }, { name: "Mortgage Loans", href: "/mortgage-loans" }, { name: content.name, href: content.path }]}
            />
            <p className="mt-6 text-sm font-semibold text-violet-800">{content.eyebrow}</p>
            <h1 className="mt-2 max-w-3xl text-balance text-3xl font-semibold tracking-tight sm:text-5xl">{content.h1}</h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-700">{content.intro}</p>
            <div className="mt-8">{children}</div>
            <CalculatorDisclaimer className="mt-4 text-slate-700" />
          </div>
        </section>

        <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">{content.stepsHeading}</h2>
          <ol className="mt-5 list-decimal space-y-3 pl-5 leading-7 text-slate-700">
            {content.steps.map((step) => (
              <li key={step.name}>
                <strong className="text-slate-900">{step.name}</strong> {step.text}
              </li>
            ))}
          </ol>

          <h2 className="mt-12 text-2xl font-semibold tracking-tight">Where the starting numbers come from</h2>
          <p className="mt-3 leading-7 text-slate-700">Published lender guidelines, read on December 31, 2026. They change, and every lender has its own.</p>
          <ul className="mt-4 space-y-3 leading-7 text-slate-700">
            {content.sources.map((source) => (
              <li key={source.label}>
                <a href={source.href} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {source.label}
                </a>
                : {source.says}
              </li>
            ))}
          </ul>

          <NextStepBlock step={borrowerStep(content.funnelSource)} source={content.funnelSource.replaceAll("-", "_")} className="mt-12" />

          <h2 className="mt-12 text-2xl font-semibold tracking-tight">Common questions</h2>
          <dl className="mt-5 space-y-6">
            {content.faqs.map((item) => (
              <div key={item.q}>
                <dt className="font-semibold text-slate-900">{item.q}</dt>
                <dd className="mt-1.5 leading-7 text-slate-700">{item.a}</dd>
              </div>
            ))}
          </dl>

          <nav aria-label="Related pages" className="mt-12">
            <h2 className="text-2xl font-semibold tracking-tight">Related</h2>
            <ul className="mt-4 space-y-2">
              {content.related.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={LINK}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <SiloNav silo="mortgage" currentPath={content.path} tone="light" className="mt-12" />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
