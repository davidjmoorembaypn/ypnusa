import { nmlsLookupUrl } from "@/lib/nmls-lookup";
import type { OfficerProfileRecord } from "@/lib/types";

/**
 * Page data (JSON-LD) for a loan officer's public page: who they are (Person) and their own
 * practice (FinancialService). Both carry their NMLS ID once the site owner has matched it on NMLS
 * Consumer Access (/admin/accounts); officers type it in themselves, so before that it is left out.
 *
 * The FinancialService is always the loan officer's, never YPN USA, which is marketing software
 * and not a lender, broker or bank.
 */

export interface VerifiedLink {
  url: string;
  /** When somebody confirmed the profile is theirs. A link without one is left out. */
  verifiedAt?: string;
}

export interface VerifiedReviews {
  average: number;
  count: number;
  /** When the figures were checked against the source. */
  verifiedAt?: string;
  /** False only when every client was asked for a review, not just the happy ones (FTC, Google). */
  gated: boolean;
}

export interface OfficerJsonLdInput {
  profile: Pick<OfficerProfileRecord, "fullName" | "nmlsId" | "phone" | "company">;
  /** The page's own address. */
  url: string;
  imageUrl?: string | null;
  /** When the site owner matched the NMLS ID on NMLS Consumer Access. */
  nmlsCheckedAt?: string;
  zips: readonly string[];
  links?: readonly VerifiedLink[];
  reviews?: VerifiedReviews;
}

function isDate(value: string | undefined): boolean {
  return Boolean(value) && !Number.isNaN(Date.parse(value as string));
}

function sameAs(links: readonly VerifiedLink[] = []): string[] {
  const good = links.filter(({ url, verifiedAt }) => isDate(verifiedAt) && URL.canParse(url) && new URL(url).protocol === "https:");
  return [...new Set(good.map(({ url }) => url))];
}

/** Google does not show stars a business puts on its own page, and a made-up rating is deceptive: without proof there is none. */
function rating(reviews: VerifiedReviews | undefined): Record<string, unknown> {
  if (!reviews || reviews.gated !== false || !isDate(reviews.verifiedAt)) return {};
  if (!Number.isInteger(reviews.count) || reviews.count < 1 || !(reviews.average >= 1 && reviews.average <= 5)) return {};
  return { aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count, bestRating: 5, worstRating: 1 } };
}

export function officerJsonLd({ profile, url, imageUrl, nmlsCheckedAt, zips, links, reviews }: OfficerJsonLdInput) {
  const { fullName, company, nmlsId, phone } = profile;
  const image = imageUrl ? { image: imageUrl } : {};
  const checked = isDate(nmlsCheckedAt);
  const nmls = checked ? { identifier: { "@type": "PropertyValue", propertyID: "NMLS ID", value: nmlsId } } : {};
  const credential = checked
    ? {
        hasCredential: {
          "@type": "EducationalOccupationalCredential",
          credentialCategory: "license",
          name: `NMLS ID ${nmlsId}`,
          url: nmlsLookupUrl(nmlsId),
          recognizedBy: { "@type": "Organization", name: "Nationwide Multistate Licensing System & Registry", url: "https://www.nmlsconsumeraccess.org/" },
        },
      }
    : {};
  const profiles = sameAs(links);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": `${url}#person`,
        name: fullName,
        jobTitle: "Mortgage Loan Officer",
        url,
        telephone: `+1${phone}`,
        ...image,
        ...nmls,
        ...credential,
        ...(company ? { worksFor: { "@type": "Organization", name: company } } : {}),
        ...(profiles.length > 0 ? { sameAs: profiles } : {}),
      },
      {
        "@type": "FinancialService",
        "@id": `${url}#service`,
        name: company ? `${fullName}, ${company}` : `${fullName}, Mortgage Loan Officer`,
        url,
        telephone: `+1${phone}`,
        ...image,
        ...nmls,
        employee: { "@id": `${url}#person` },
        areaServed: zips.map((zip) => ({
          "@type": "Place",
          name: `ZIP code ${zip}`,
          address: { "@type": "PostalAddress", postalCode: zip, addressCountry: "US" },
        })),
        ...rating(reviews),
      },
    ],
  };
}
