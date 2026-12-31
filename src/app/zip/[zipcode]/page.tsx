import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LocationPage } from "@/components/local-seo/location-page";
import { ZipMarketPage } from "@/components/local-seo/zip-market-page";
import { BorrowerZipPage } from "@/components/local-seo/borrower-zip-page";
import { BORROWER_ZIP_PAGES, borrowerZipKeywords, borrowerZipPage } from "@/content/borrower-zip-pages";
import { publicOfficerPageForZip } from "@/lib/officer-profile";
import { FLAGSHIP_ZIPS, flagshipZip } from "@/content/zip-flagship";
import { downPaymentHelpArea } from "@/content/down-payment-help";
import { countiesForZip } from "@/lib/loan-limits";
import { buildZipLocalIntel } from "@/content/zip-local-intel";
import { clampDescription, firstSentence } from "@/lib/seo/meta-description";
import { pageTitle, socialImageFor } from "@/lib/seo";
import { LOCAL_SEO_PROFILES, getLocalSeoProfile, getPublicBusinessProfile } from "@/lib/local-seo";
import { paidLedgerClaimedZips } from "@/lib/territory";
import { zipPaymentScenario } from "@/lib/zip-payment-scenario";
import { ZIP_PUBLIC_ORIGIN, isZipIndexable, nearestIndexableZips, zipCanonicalUrl, zipLanguages } from "@/lib/zip-index";

type Props = {
  params: Promise<{ zipcode: string }>;
};

/**
 * ISR: prerender the flagship and hand-written ZIP codes, render any other real ZIP code on first
 * request, and refresh hourly so a page turns indexable soon after its ZIP code is claimed (and
 * back to noindex after it is released).
 */
export const revalidate = 3600;

export function generateStaticParams() {
  const zips = new Set<string>([
    ...FLAGSHIP_ZIPS.map((z) => z.zip),
    ...LOCAL_SEO_PROFILES.filter((p) => p.kind === "zip").map((p) => p.slug),
    ...BORROWER_ZIP_PAGES.map((p) => p.zip),
  ]);
  return [...zips].map((zipcode) => ({ zipcode }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { zipcode } = await params;
  const intel = /^\d{5}$/.test(zipcode) ? buildZipLocalIntel(zipcode) : null;
  if (!intel) notFound();

  const indexable = isZipIndexable(zipcode);
  // Always the bare /zip/<zip> address: no ?zip=, no UTM tags.
  const canonical = zipCanonicalUrl(zipcode);

  const borrower = borrowerZipPage(zipcode);
  if (borrower) {
    // Written for borrower searches: "home loans Visalia 93291", "FHA loans Visalia", ...
    const title = `${borrower.city} Home Loans ${zipcode}: FHA, VA & First-Time Buyers`;
    const description = clampDescription(
      `Home loans in ${borrower.city}, ${borrower.stateCode} ${zipcode}: FHA, VA, conventional, first-time buyer, pre-approval and refinance help from a licensed local loan officer. ${borrower.county} loan limits and tax facts.`,
    );
    return {
      title: pageTitle(title),
      description,
      keywords: borrowerZipKeywords(borrower),
      alternates: { canonical, languages: zipLanguages(zipcode) },
      openGraph: { type: "website", url: canonical, title, description, siteName: "YPN USA", images: [socialImageFor(ZIP_PUBLIC_ORIGIN)] },
      robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    };
  }

  const profile = getLocalSeoProfile("zip", zipcode);
  const place = intel.city && intel.state ? `${intel.city}, ${intel.state}` : "ZIP code";
  const title = `Mortgage Help in ${place} ${zipcode}`;
  const description = profile
    ? // Lead with the page's first sentence and the next step: the full introduction runs ~300 characters.
      clampDescription(`${firstSentence(profile.introduction)} Connect with a licensed loan officer for ZIP code ${zipcode}.`)
    : clampDescription(
        `Local mortgage facts for ${place} ${zipcode}: loan limits, property tax context and estimated 60-day home-buying activity. Talk to a licensed loan officer.`,
      );

  return {
    title,
    description,
    keywords: [
      `mortgage help ${zipcode}`,
      `exclusive mortgage leads ${intel.city} ${zipcode}`,
      `${intel.city} ${zipcode} home loans`,
      ...(profile ? [`mortgage professional ${profile.county}`, ...profile.neighborhoods.map((n) => `${n} home financing`)] : []),
    ],
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: canonical,
      title,
      description,
      siteName: "YPN USA",
      images: [socialImageFor(ZIP_PUBLIC_ORIGIN)],
    },
    // The indexation gate (src/lib/zip-index.ts): flagship, hand-written or claimed ZIP codes only.
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export default async function ZipMortgagePage({ params }: Props) {
  const { zipcode } = await params;
  const owner = /^\d{5}$/.test(zipcode) ? publicOfficerPageForZip(zipcode) : null;
  const intel = /^\d{5}$/.test(zipcode) ? buildZipLocalIntel(zipcode, new Date(), owner) : null;
  // Not five digits, or not a real ZIP code in the bundled data: a 404, never a made-up page.
  if (!intel) notFound();

  const indexable = isZipIndexable(zipcode);
  const neighbors = indexable ? nearestIndexableZips(zipcode, 5) : [];
  // A ZIP code held by a loan officer is that officer's own marketing, and an ad that names a rate has
  // to name an APR (Regulation Z, 12 CFR 1026.24). So the estimate stays off until the officer asks for it.
  const scenario = paidLedgerClaimedZips().has(zipcode) ? null : zipPaymentScenario(zipcode);
  const county = intel.county ?? countiesForZip(zipcode)?.[0]?.county?.name;
  const helpArea = county ? downPaymentHelpArea({ zip: zipcode, city: intel.city, state: intel.state, county }) : null;
  const borrower = borrowerZipPage(zipcode);
  if (borrower) {
    return <BorrowerZipPage page={borrower} intel={intel} neighbors={neighbors} owner={owner} scenario={scenario} helpArea={helpArea} />;
  }
  const profile = getLocalSeoProfile("zip", zipcode);
  if (profile) {
    return <LocationPage profile={profile} business={getPublicBusinessProfile()} zipIntel={indexable ? { intel, neighbors } : undefined} scenario={scenario} helpArea={helpArea} owner={owner} />;
  }
  const sameCityZip = indexable ? undefined : flagshipZip(zipcode)?.sameCityAs;
  return <ZipMarketPage intel={intel} indexable={indexable} neighbors={neighbors} sameCityZip={sameCityZip} scenario={scenario} helpArea={helpArea} owner={owner} />;
}
