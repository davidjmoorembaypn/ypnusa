import type { Metadata } from "next";
import { FounderDisclosure } from "@/components/founder-disclosure";
import { ShareLinks } from "@/components/share/share-links";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BreadcrumbSchema } from "@/components/seo/breadcrumbs";
import { CheckZipServiceSchema } from "@/components/seo/silo-schema";
import { ZipDemandCheck } from "@/components/zip-demand-check";
import { marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const origin = MARKETING_SITE_URL;
  return marketingMetadata({
    title: "Claim an Exclusive ZIP Code With 24/7 AI Intake | YPN USA",
    description:
      "See if your ZIP code is open, with a Census-based demand estimate. One loan officer per ZIP code within YPN USA, plus a 24/7 AI to qualify borrowers.",
    path: "/check-zip",
    origin,
  });
}

export default function CheckZipPage() {
  return (
    <div className="ypn-light flex min-h-full flex-col bg-slate-50 text-slate-900">
      <SiteHeader variant="focused" tone="light" />
      <BreadcrumbSchema items={[{ name: "Home", href: "/" }, { name: "Check your ZIP code", href: "/check-zip" }]} />
      <CheckZipServiceSchema />
      <main id="main-content" className="flex-1">
        <section className="mx-auto w-full max-w-3xl px-5 py-16 md:py-20">
          <h1 className="text-3xl font-semibold leading-tight md:text-5xl">
            Check whether your exclusive ZIP code is available, with a 24/7 AI assistant to qualify borrowers
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-700">
            See whether your ZIP code is available within YPN USA, plus an estimate of the households
            that buy, sell or move there in a typical 60 days, built on U.S. Census Bureau data. Checking is free, no credit card. A ZIP code locks at
            your first payment on a paid plan.
          </p>
          <div className="mt-8">
            <ZipDemandCheck />
          </div>
          <ShareLinks
            url={`${MARKETING_SITE_URL}/check-zip`}
            title="Check whether your ZIP code is open"
            label="Share the ZIP code checker"
            className="mt-10"
          />
          <p className="mt-10 max-w-2xl border-t border-slate-200 pt-6 text-xs leading-6 text-slate-600">
            YPN Inc. &middot; <FounderDisclosure />. Demand figures are estimates, not a
            guarantee of leads or loans. Marketing technology only — not a commitment to lend.
          </p>
        </section>
      </main>
      <SiteFooter tone="light" />
    </div>
  );
}
