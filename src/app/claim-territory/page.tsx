import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BreadcrumbSchema } from "@/components/seo/breadcrumbs";
import { ClaimTerritoryServiceSchema } from "@/components/seo/silo-schema";
import { FounderTrustCard } from "@/components/founder-trust-card";
import { TerritoryClaim } from "@/components/territory-claim";
import { marketingMetadata } from "@/lib/seo";
import { PAGE_SEO } from "@/lib/seo/page-seo";
import { MARKETING_SITE_URL } from "@/lib/site";

/**
 * Migrated from ypnus.com's WordPress /claim-territory page (see
 * src/content/wp-import/index.ts), with one deliberate change: the original
 * embedded a WPForms shortcode whose <form action="..."> only resolves
 * correctly when WordPress itself renders the page for a real visitor — the
 * export script fetched it via the REST API, which baked in that request's
 * URL instead of a submittable endpoint, so the form as exported is dead.
 * The surrounding hand-written copy is real and kept; the broken form block
 * is replaced with this app's own working <TerritoryClaim /> (already wired
 * to /api/territory/check and /api/demo-request).
 *
 * Light theme: the founder trust card sits above the ZIP code check so a loan officer sees who is
 * behind the product before deciding. The wording of the page is unchanged.
 */
export async function generateMetadata(): Promise<Metadata> {
  const origin = MARKETING_SITE_URL;
  return marketingMetadata({
    ...PAGE_SEO.claimTerritory,
    absoluteTitle: true,
    path: "/claim-territory",
    origin,
  });
}

export default function ClaimTerritoryPage() {
  return (
    <div className="flex min-h-full flex-col bg-white text-slate-900">
      <SiteHeader variant="focused" tone="light" />
      <BreadcrumbSchema items={[{ name: "Home", href: "/" }, { name: "Claim your ZIP code", href: "/claim-territory" }]} />
      <ClaimTerritoryServiceSchema />
      <main id="main-content" className="flex-1">
        <section className="border-b border-slate-200 bg-slate-50">
          <div className="mx-auto w-full max-w-3xl px-5 py-12 md:py-16">
            <h1 className="text-balance text-3xl font-semibold leading-tight text-[#13254a] md:text-5xl">Claim your exclusive ZIP code</h1>
            <p className="mt-4 max-w-xl text-lg text-slate-700">
              One licensed loan officer per ZIP code. Tell us which ZIP code you want and we&rsquo;ll confirm
              availability and get you started. Checking is free. A 15-day free trial lets you try the tools; your ZIP code locks at your
              first payment, so pay now if you want it locked today.
            </p>
            <FounderTrustCard className="mt-6 max-w-xl" />
            <p className="mt-4 max-w-xl rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-950">
              Territory is first-come, first-served. Once your ZIP code is claimed, no other YPN USA loan officer
              can take it from you.
            </p>
            <div className="mt-8">
              <TerritoryClaim source="claim_territory_page" />
            </div>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-slate-800">
              <li>&#10003; Free to check</li>
              <li>&#10003; Cancel anytime</li>
              <li>&#10003; One loan officer per ZIP code</li>
            </ul>
          </div>
        </section>
        <section className="mx-auto w-full max-w-3xl px-5 py-12">
          <div className="max-w-xl">
            <h2 className="text-lg font-semibold text-[#13254a]">What happens after you submit</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-slate-700">
              <li>We confirm your ZIP code is still open. Territory locks only after you are on a paid plan.</li>
              <li>You can start on the Free plan right away: the AI borrower intake assistant and Cerebro diagnostics.</li>
              <li>Lock the ZIP code whenever you are ready by choosing Pro, Growth or Exclusive.</li>
            </ol>
          </div>
          <p className="mt-8 text-slate-700">
            Haven&rsquo;t seen the numbers for your ZIP code yet?{" "}
            <Link href="/check-zip" className="font-semibold text-[#13254a] underline underline-offset-4">
              Check your 60-day ZIP code estimate free
            </Link>
            <br />
            Ready to lock your ZIP code today?{" "}
            <Link href="/pricing" className="font-semibold text-[#13254a] underline underline-offset-4">
              See plans &amp; pricing
            </Link>
          </p>
          <p className="mt-10 max-w-2xl border-t border-slate-200 pt-6 text-xs leading-6 text-slate-700">
            YPN Inc. &middot; David Jonathan Moore, MBA, NMLS #787257 &middot; Equal Housing Opportunity &middot;{" "}
            <a
              href="https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/787257"
              target="_blank"
              rel="noopener nofollow"
              className="underline"
            >
              NMLS Consumer Access
            </a>{" "}
            &middot; Not a commitment to lend. You remain responsible for RESPA, TCPA and state licensing
            compliance.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
