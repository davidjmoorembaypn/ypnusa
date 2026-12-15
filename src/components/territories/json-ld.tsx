import { PUBLIC_PRICING_TIERS } from "@/lib/pricing";
import { ORGANIZATION_ID, faqJsonLd, jsonLdScript, monthlyOfferPriceSpecification } from "@/lib/seo";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { CityPage, SpokePage } from "@/lib/territories";

/** Date the figures on the territory pages were last checked against their sources. */
export const TERRITORIES_REVIEWED_ON = "2026-12-15";

/**
 * The public plans as offers, with prices read from the price list so they cannot drift from
 * /pricing. Each offer is named with the price list's own line on ZIP codes, so the free plan says
 * it has no ZIP code lock.
 */
function planOffers() {
  return PUBLIC_PRICING_TIERS.map((tier) => {
    const price = tier.price.replace(/[^0-9.]/g, "");
    return {
      "@type": "Offer",
      name: `${tier.name}: ${tier.zipCapacityLabel}`,
      price,
      priceCurrency: "USD",
      ...(Number(price) > 0 ? { priceSpecification: monthlyOfferPriceSpecification(price) } : {}),
      url: `${MARKETING_SITE_URL}/pricing`,
    };
  });
}

/**
 * The service a city page describes. The provider is the site's one Organization node (legal
 * name YPN Inc.), referenced by @id so no second company node is created. No LocalBusiness: YPN
 * USA has no office in these cities.
 */
export function cityServiceJsonLd(page: CityPage) {
  const { city, zips } = page.facts;
  const url = `${MARKETING_SITE_URL}${page.path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: `Exclusive ZIP code territories for mortgage loan officers in ${city.city}, ${city.stateCode}`,
    serviceType: "Marketing technology and territory tools for licensed mortgage loan officers",
    description: page.description,
    url,
    provider: { "@id": ORGANIZATION_ID },
    audience: { "@type": "BusinessAudience", audienceType: "Licensed mortgage loan officers and branch managers" },
    areaServed: [
      { "@type": "City", name: city.city, containedInPlace: { "@type": "AdministrativeArea", name: `${city.county}, California` } },
      ...zips.map((zip) => ({ "@type": "PostalCodeSpecification", postalCode: zip.zip, addressRegion: "CA", addressCountry: "US" })),
    ],
    offers: planOffers(),
  };
}

export function spokeArticleJsonLd(page: SpokePage) {
  const url = `${MARKETING_SITE_URL}${page.path}`;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: page.h1,
    description: page.description,
    url,
    mainEntityOfPage: url,
    inLanguage: "en-US",
    wordCount: page.words,
    datePublished: TERRITORIES_REVIEWED_ON,
    dateModified: TERRITORIES_REVIEWED_ON,
    // The company is the author. The founder's byline goes on only after he has read the guide.
    author: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    audience: { "@type": "BusinessAudience", audienceType: "Licensed mortgage loan officers" },
    about: { "@type": "City", name: `${page.city.city}, California` },
  };
}

export function collectionJsonLd({ path, name, description, parts }: { path: string; name: string; description: string; parts: Array<{ name: string; path: string }> }) {
  const url = `${MARKETING_SITE_URL}${path}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#page`,
    url,
    name,
    description,
    publisher: { "@id": ORGANIZATION_ID },
    hasPart: parts.map((part) => ({ "@type": "WebPage", name: part.name, url: `${MARKETING_SITE_URL}${part.path}` })),
  };
}

export { faqJsonLd };

/** One or more JSON-LD blocks, each its own script, escaped so text can never close the tag. */
export function JsonLd({ data }: { data: object | readonly object[] }) {
  const blocks = Array.isArray(data) ? data : [data];
  return (
    <>
      {blocks.map((block, index) => (
        <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(block) }} />
      ))}
    </>
  );
}
