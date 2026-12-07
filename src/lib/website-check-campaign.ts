import { MARKETING_SITE_URL } from "@/lib/site";

export const WEBSITE_CHECK_PATH = "/tools/website-seo-check";
export const WEBSITE_CHECK_CAMPAIGN = "loan_officer_website_scorecard";
export const WEBSITE_CHECK_SIGNUP_PARTNER = "signup_partner";

type SearchParams = Pick<URLSearchParams, "get">;
type PartnerMedium = "partner_email" | "partner_share";

/** Campaign identifiers are organization slugs. They never carry a website address or contact data. */
export function websiteCheckPartnerCode(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 48 || /\d{7,}/.test(value)) return undefined;
  return /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/.test(value) ? value : undefined;
}

export function websiteCheckPartnerFromCampaign(params: SearchParams): string | undefined {
  const medium = params.get("utm_medium");
  if (params.get("utm_campaign") !== WEBSITE_CHECK_CAMPAIGN || (medium !== "partner_email" && medium !== "partner_share")) {
    return undefined;
  }
  return websiteCheckPartnerCode(params.get("utm_source"));
}

export function websiteCheckPartnerFromSignup(params: SearchParams): string | undefined {
  return params.get("signup_entry") === "website_check"
    ? websiteCheckPartnerCode(params.get(WEBSITE_CHECK_SIGNUP_PARTNER))
    : undefined;
}

/** A fresh link to the public checker. The audited page, report and input never travel with it. */
export function websiteCheckCampaignUrl(partner: string | undefined, medium: PartnerMedium): string {
  const url = new URL(WEBSITE_CHECK_PATH, MARKETING_SITE_URL);
  url.searchParams.set("utm_source", websiteCheckPartnerCode(partner) ?? "scorecard_share");
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", WEBSITE_CHECK_CAMPAIGN);
  return url.toString();
}
