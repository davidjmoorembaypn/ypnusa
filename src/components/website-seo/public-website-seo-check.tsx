"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { WebsiteSeoCheck } from "@/components/website-seo/website-seo-check";
import { freeSignupHref } from "@/lib/checkout";
import { websiteCheckPartnerFromCampaign } from "@/lib/website-check-campaign";

function Scorecard({ partner }: { partner?: string }) {
  const signupHref = freeSignupHref("website_check", undefined, partner);

  return (
    <>
      <WebsiteSeoCheck
        endpoint="/api/tools/website-seo-check"
        source="public"
        askPlace
        campaignPartner={partner}
        unlockHref={signupHref}
        unlockLabel="Create a free account to get it"
      />

      <section className="mx-auto mt-12 max-w-3xl rounded-3xl border border-white/15 bg-white/5 p-6 text-center">
        <h2 className="text-2xl font-semibold">Get the full check, free</h2>
        <p className="mt-3 text-white/80">
          A free YPN USA account adds broken-link, sitemap and robots.txt checks, matches your site against your own
          name, NMLS ID and phone, saves your results, and writes the paste-in fixes with your details.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Link href={signupHref} className="inline-flex rounded-full bg-white px-6 py-3 font-bold text-[#17152f]">
            Create my free account
          </Link>
          <Link href="/pricing" className="inline-flex rounded-full border border-white/25 px-6 py-3 font-semibold text-white/85 hover:bg-white/10">
            See plans →
          </Link>
        </div>
      </section>
    </>
  );
}

function CampaignScorecard() {
  const params = useSearchParams();
  return <Scorecard partner={websiteCheckPartnerFromCampaign(params)} />;
}

export function PublicWebsiteSeoCheck() {
  return (
    <Suspense fallback={<Scorecard />}>
      <CampaignScorecard />
    </Suspense>
  );
}
