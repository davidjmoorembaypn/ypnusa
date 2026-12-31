import { officerPagePath, officerPhotoUrl, type PublicOfficerPage } from "@/lib/officer-profile";
import { officerJsonLd } from "@/lib/seo/officer-json-ld";
import { MARKETING_SITE_URL } from "@/lib/site";

function officerUrl(page: PublicOfficerPage): string {
  return `${MARKETING_SITE_URL}${officerPagePath(page.slug)}`;
}

/** The id other page data points at to say "this page is about this loan officer's service". */
export function officerServiceId(page: PublicOfficerPage): string {
  return `${officerUrl(page)}#service`;
}

/** One loan officer's page data, the same wherever it appears: their own page and every ZIP code page they hold. */
export function officerPageJsonLd(page: PublicOfficerPage) {
  return officerJsonLd({
    profile: page.profile,
    url: officerUrl(page),
    imageUrl: page.photo ? `${MARKETING_SITE_URL}${officerPhotoUrl(page.userId, page.photo)}` : null,
    nmlsCheckedAt: page.nmlsCheckedAt,
    zips: page.zips,
  });
}
