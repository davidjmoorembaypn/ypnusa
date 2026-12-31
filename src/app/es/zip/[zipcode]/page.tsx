import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BorrowerZipPage } from "@/components/local-seo/borrower-zip-page";
import { borrowerZipPageEs, SPANISH_ZIPS } from "@/content/borrower-zip-pages-es";
import { downPaymentHelpArea } from "@/content/down-payment-help";
import { buildZipLocalIntel } from "@/content/zip-local-intel";
import { publicOfficerPageForZip } from "@/lib/officer-profile";
import { clampDescription } from "@/lib/seo/meta-description";
import { pageTitle, socialImageFor } from "@/lib/seo";
import { paidLedgerClaimedZips } from "@/lib/territory";
import { ZIP_PUBLIC_ORIGIN, nearestIndexableZips, spanishZipUrl, zipLanguages } from "@/lib/zip-index";
import { zipPaymentScenario } from "@/lib/zip-payment-scenario";

type Props = { params: Promise<{ zipcode: string }> };

/** Refreshed hourly like the English page, so the loan officer card and the payment estimate stay in step. */
export const revalidate = 3600;

export function generateStaticParams() {
  return SPANISH_ZIPS.map((zipcode) => ({ zipcode }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { zipcode } = await params;
  const page = borrowerZipPageEs(zipcode);
  if (!page) notFound();
  const canonical = spanishZipUrl(zipcode);
  const title = `Préstamos para casa en ${page.city} ${zipcode}: FHA y VA`;
  const description = clampDescription(
    `Préstamos para casa en ${page.city}, ${page.stateCode} ${zipcode}: FHA, VA, primera casa, preaprobación y refinanciamiento con un oficial de préstamos local con licencia.`,
  );
  return {
    title: pageTitle(title),
    description,
    alternates: { canonical, languages: zipLanguages(zipcode) },
    openGraph: { type: "website", locale: "es_US", url: canonical, title, description, siteName: "YPN USA", images: [socialImageFor(ZIP_PUBLIC_ORIGIN)] },
    robots: { index: true, follow: true },
  };
}

/** The Spanish version of a hand-written borrower ZIP code page. Any other ZIP code is a 404: there are no machine-made ones. */
export default async function SpanishZipPage({ params }: Props) {
  const { zipcode } = await params;
  const page = borrowerZipPageEs(zipcode);
  const intel = page ? buildZipLocalIntel(zipcode) : null;
  if (!page || !intel) notFound();
  // Off on a ZIP code a loan officer holds, for the same reason as on the English page.
  const scenario = paidLedgerClaimedZips().has(zipcode) ? null : zipPaymentScenario(zipcode);
  return (
    <BorrowerZipPage
      page={page}
      intel={intel}
      neighbors={nearestIndexableZips(zipcode, 5)}
      owner={publicOfficerPageForZip(zipcode)}
      scenario={scenario}
      helpArea={downPaymentHelpArea({ zip: zipcode, city: page.city, state: page.stateCode, county: page.county })}
      lang="es"
    />
  );
}
