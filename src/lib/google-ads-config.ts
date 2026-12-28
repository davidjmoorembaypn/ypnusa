/**
 * The three public Google Ads ids. In a file of its own with no "@/" imports, because next.config.ts
 * reads it too (for the Content-Security-Policy) and cannot resolve that alias.
 */

export interface GoogleAdsConfig {
  /** Google Ads tag id, e.g. "AW-123456789". */
  id: string;
  signupLabel: string;
  purchaseLabel: string;
}

const ADS_ID = /^AW-\d{6,14}$/;
const LABEL = /^[A-Za-z0-9_-]{5,60}$/;

/** Google Ads shows the label alone or as "AW-123456789/Label"; either can be pasted. */
function normalizeLabel(raw: string | undefined): string | null {
  const label = raw?.trim().split("/").pop() ?? "";
  return LABEL.test(label) ? label : null;
}

/** Null unless the id and both labels are set and well formed: a half-set tag would count wrongly. */
export function parseGoogleAdsConfig(id: string | undefined, signup: string | undefined, purchase: string | undefined): GoogleAdsConfig | null {
  const adsId = id?.trim().toUpperCase() ?? "";
  const signupLabel = normalizeLabel(signup);
  const purchaseLabel = normalizeLabel(purchase);
  if (!ADS_ID.test(adsId) || !signupLabel || !purchaseLabel) return null;
  return { id: adsId, signupLabel, purchaseLabel };
}

/** Next.js replaces these three names with their values at build time, so each must be written out in full. */
export function googleAdsConfig(): GoogleAdsConfig | null {
  return parseGoogleAdsConfig(
    process.env.NEXT_PUBLIC_GOOGLE_ADS_ID,
    process.env.NEXT_PUBLIC_GADS_SIGNUP_LABEL,
    process.env.NEXT_PUBLIC_GADS_PURCHASE_LABEL,
  );
}
