import { requireFeature } from "@/lib/feature-flags";
import type { Metadata } from "next";
import { SiloNav } from "@/components/silo-nav";
import Link from "next/link";
import { MarketingToolForm } from "@/components/marketing-tool-form";
import { GbpPlaybookCard } from "@/components/gbp-playbook-card";
import { serializeJsonLd } from "@/lib/local-seo";
import { marketingMetadata } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { homeTrail } from "@/lib/seo/breadcrumbs";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";

export async function generateMetadata(): Promise<Metadata> {
  return marketingMetadata({
    title: PAGE_SEO.gbpOptimizer.title,
    absoluteTitle: true,
    description: PAGE_SEO.gbpOptimizer.description,
    path: "/tools/gbp-optimizer",
  });
}

export default async function GbpOptimizerPage() {
  requireFeature("tool_gbp");
  const origin = MARKETING_SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${origin}/tools/gbp-optimizer#app`,
    name: "YPN USA Google Business Profile Optimizer",
    url: `${origin}/tools/gbp-optimizer`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    isPartOf: { "@id": `${MARKETING_SITE_URL}/#organization` },
    isAccessibleForFree: true,
    // Google's software-app rich result needs an offer; these tools are free.
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Free tool that generates a Google Business Profile audit, optimized business description, post ideas and local SEO actions for mortgage and real estate professionals.",
  };
 return <main className="min-h-screen ypn-aurora px-4 py-10 text-white sm:px-6">
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
  <div className="mx-auto max-w-6xl">
  <nav className="flex items-center justify-between"><Link href="/" className="font-bold">YPN <span className="text-violet-300">USA</span></Link><Link href="/tools/social-writer" className="text-sm text-white/65 hover:text-white">Social Writer →</Link></nav>
  <header className="mx-auto max-w-3xl py-12 text-center sm:py-16"><Breadcrumbs items={homeTrail({ name: "Free tools", href: "/tools/loan-officers" }, { name: "Google Business Profile Optimizer", href: "/tools/gbp-optimizer" })} className="mb-6 flex justify-center" /><p className="text-xs font-bold uppercase tracking-[.24em] text-violet-300">Free AI marketing tool</p><h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-6xl">Google Business Profile Optimizer</h1><p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/80">Turn the information you provide into a clearer local profile strategy, stronger business description, Google Post ideas and prioritized optimization actions.</p><p className="mt-3 text-sm text-white/60">No Google login required. This tool drafts recommendations; it does not access or modify your Google profile.</p></header>
  <MarketingToolForm tool="gbp" />
  <GbpPlaybookCard tone="dark" />
  <section className="mx-auto mt-14 max-w-3xl text-center"><h2 className="text-2xl font-semibold">Want the AI to keep working after the audit?</h2><p className="mt-3 text-white/80">YPN USA turns one-time recommendations into an ongoing growth workflow for mortgage and real estate professionals.</p><div className="mt-6 flex flex-wrap items-center justify-center gap-4"><Link href="/#territories" className="inline-flex rounded-full bg-white px-6 py-3 font-bold text-[#17152f]">Check Your ZIP Code — Free</Link><Link href="/pricing" className="inline-flex rounded-full border border-white/25 px-6 py-3 font-semibold text-white/85 hover:bg-white/10">See paid plans →</Link></div><p className="mt-5 text-sm text-white/80">Learn more in our guide to <Link href="/topics/local-seo-for-loan-officers" className="font-semibold underline hover:text-white">local SEO for loan officers</Link>.</p></section>

  <SiloNav silo="growth" currentPath="/tools/gbp-optimizer" className="mx-auto mt-12 max-w-3xl" />
 </div></main>;
}
