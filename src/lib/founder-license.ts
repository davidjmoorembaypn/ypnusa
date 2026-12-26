/**
 * THE ONE PLACE for David Jonathan Moore's own license numbers.
 *
 * Both are empty on purpose (owner's instruction, Dec 25 2026): neither number may be published
 * until David supplies a verified one. While a value is empty, every page, email, disclosure and
 * JSON-LD node that would show it simply leaves it out.
 *
 * To put a verified number back, type its digits below and change nothing else. The footer, the
 * disclosure lines, the founder cards, /about, /licensing-disclosures, post bylines, outreach
 * signatures, structured data and the house officer record all read from here. Never type a number
 * anywhere else: src/lib/founder-license.test.ts fails if a retired number comes back.
 *
 * This is only about the founder. A subscribing loan officer's own NMLS ID and state licenses live
 * in their profile (src/lib/officer-profile.ts) and are not affected by this file.
 */
export interface FounderLicenseNumbers {
  /** Individual NMLS ID, digits only. */
  nmlsId: string;
  /** California DRE license number, digits only. */
  caDre: string;
}

export const FOUNDER_LICENSE_NUMBERS: Readonly<FounderLicenseNumbers> = {
  nmlsId: "",
  caDre: "",
};

export interface FounderLicense {
  nmlsId?: string;
  caDre?: string;
  /** "NMLS #123", or "" while there is no verified number. */
  nmlsLabel: string;
  /** Every verified number, "NMLS #123 · California DRE #456", or "". */
  label: string;
  /** His record on NMLS Consumer Access; undefined while there is no verified number. */
  nmlsUrl?: string;
}

export function founderLicense(numbers: Readonly<FounderLicenseNumbers> = FOUNDER_LICENSE_NUMBERS): FounderLicense {
  const nmlsId = numbers.nmlsId.trim() || undefined;
  const caDre = numbers.caDre.trim() || undefined;
  const nmlsLabel = nmlsId ? `NMLS #${nmlsId}` : "";
  return {
    nmlsId,
    caDre,
    nmlsLabel,
    label: [nmlsLabel, caDre ? `California DRE #${caDre}` : ""].filter(Boolean).join(" · "),
    nmlsUrl: nmlsId ? `https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/${nmlsId}` : undefined,
  };
}

export const FOUNDER_LICENSE: FounderLicense = founderLicense();

/** For plain text after a name or byline: " · NMLS #123", or "" while there is no verified number. */
export const FOUNDER_NMLS_SUFFIX: string = FOUNDER_LICENSE.nmlsLabel ? ` · ${FOUNDER_LICENSE.nmlsLabel}` : "";

/** For running prose: " (NMLS #123)", or "" while there is no verified number. */
export const FOUNDER_NMLS_PARENTHETICAL: string = FOUNDER_LICENSE.nmlsLabel ? ` (${FOUNDER_LICENSE.nmlsLabel})` : "";
