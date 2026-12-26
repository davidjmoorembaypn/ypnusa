import { CalculatorDisclaimer } from "@/components/calculator-disclaimer";
import type { Metadata } from "next";
import { SiloNav } from "@/components/silo-nav";
import Link from "next/link";
import { NextStepBlock } from "@/components/next-step";
import { borrowerStep } from "@/lib/cta/next-steps";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EquitySnapshot } from "@/components/equity-snapshot";
import { serializeJsonLd } from "@/lib/local-seo";
import { marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({
    title: "Home Equity Snapshot",
    description:
      "Free home equity calculator: estimate equity, loan-to-value and an illustrative cash-out ceiling from values you enter. A starting point, not a loan offer.",
    path: "/tools/equity",
  });
}

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Mortgage Loans", href: "/mortgage-loans" },
  { name: "Home Equity Snapshot" },
];

export default async function EquitySnapshotPage() {
  const origin = MARKETING_SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${origin}/tools/equity#app`,
    name: "YPN USA Home Equity Snapshot",
    url: `${origin}/tools/equity`,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    // Always the marketing-site entity id (see layout.tsx's @graph) — the
    // canonical Organization node regardless of which host served this page.
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#organization` },
    isAccessibleForFree: true,
    // Google's software-app rich result needs an offer; these tools are free.
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Free borrower tool that estimates home equity, loan-to-value, and an illustrative cash-out ceiling from values the visitor provides. Educational estimate only, not an appraisal or eligibility determination.",
  };
  return (
    <main className="min-h-screen bg-[#09081b] px-4 py-10 text-white sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <div className="mx-auto max-w-6xl">
        <nav className="flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-violet-700 text-sm font-black">
              Y
            </span>
            YPN <span className="-ml-1 text-violet-300">USA</span>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/10"
          >
            Back to home
          </Link>
        </nav>

        <Breadcrumbs items={breadcrumbItems} className="mt-6" />

        <header className="mx-auto max-w-3xl py-12 text-center sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">
            Free borrower tool
          </p>
          <h1 className="mt-4 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            See what your estimated home equity could unlock.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-white/60 sm:text-lg">
            Run a private first-pass snapshot with no signup. If you want help interpreting it,
            you can optionally ask a licensed loan officer to review the values you entered.
          </p>
        </header>

        <EquitySnapshot />
        <CalculatorDisclaimer className="mt-4 text-center text-white/70" />

        {/* A homeowner tool ends at the borrower intake, never at loan officer plans (audience silos). */}
        <NextStepBlock step={borrowerStep("tools-equity")} source="tools_equity" tone="dark" className="mx-auto mt-14 max-w-3xl" />

        <SiloNav silo="mortgage" currentPath="/tools/equity" className="mt-10" />

        <footer className="mt-10 border-t border-white/10 py-8 text-center text-xs leading-5 text-white/60">
          Educational estimate only. YPN USA does not perform an appraisal, determine eligibility,
          or promise proceeds through this calculator.
        </footer>
      </div>
    </main>
  );
}
