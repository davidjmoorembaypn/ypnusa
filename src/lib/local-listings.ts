import { withMarketingDisclosures } from "@/lib/compliance/guardrails";
import { readAgentOnboarding, readDb, writeDb } from "@/lib/db";
import { formatUsPhone, officerPagePath, publicOfficerPageFor } from "@/lib/officer-profile";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { LocalListingsRecord, OfficerProfileRecord } from "@/lib/types";

/**
 * Free business listings checklist for loan officers (/dashboard/listings).
 *
 * The officer lists themselves on each free directory; this module only gives them the
 * sign-up links, the exact details to paste (so every listing matches), and remembers
 * which ones they marked done. Nothing here contacts a directory or submits anything.
 */

export interface ListingSite {
  id: string;
  name: string;
  /** Official page where a business starts a free listing or claims an existing one. */
  url: string;
  /** Why it matters, in one line. */
  why: string;
  /** The one thing to know before starting. */
  tip: string;
  /** Roughly how long the sign-up takes, for the officer's planning. */
  minutes: number;
}

export const LISTING_SITES: readonly ListingSite[] = [
  {
    id: "google",
    name: "Google Business Profile",
    url: "https://business.google.com/add",
    why: "Puts you on Google Maps and in local search results. The most important one.",
    tip: "Working from home? Google asks you to hide your address and list the area you serve. P.O. boxes aren't accepted. Google may verify you by text, email, postcard or a short video.",
    minutes: 20,
  },
  {
    id: "bing",
    name: "Bing Places",
    url: "https://www.bing.com/forbusiness",
    why: "Puts you on Bing search and Bing Maps.",
    tip: "Once your Google profile is live, Bing can import it, which saves retyping.",
    minutes: 10,
  },
  {
    id: "apple",
    name: "Apple Business",
    url: "https://business.apple.com/",
    why: "Puts you on Apple Maps and in Siri answers on every iPhone.",
    tip: "Apple verifies your business with an EIN or D-U-N-S number, your website or a business document. It lists places customers can visit, so skip it if you only work from home.",
    minutes: 15,
  },
  {
    id: "data-axle",
    name: "Data Axle",
    url: "https://local-listings.data-axle.com/search",
    why: "A business data supplier whose records feed other directories and apps.",
    tip: "Search for your business, then claim it or add it. The free plan is all you need; skip any upgrade.",
    minutes: 10,
  },
  {
    id: "foursquare",
    name: "Foursquare",
    url: "https://support.foursquare.com/hc/en-us/articles/14901627020444-How-to-Add-Location-to-Foursquare",
    why: "A place database that other apps and maps draw on.",
    tip: "Adding your place is free. Claiming it to manage it costs a one-time $20, which you can skip.",
    minutes: 10,
  },
  {
    id: "yelp",
    name: "Yelp for Business",
    url: "https://biz.yelp.com/claim",
    why: "Borrowers search Yelp for local professionals and read the reviews there.",
    tip: "Claiming is free and Yelp checks it by phone. Working from home? Set a service area and hide your address. Yelp's ads are optional.",
    minutes: 10,
  },
  {
    id: "facebook",
    name: "Facebook Page",
    url: "https://www.facebook.com/pages/creation/",
    why: "Borrowers check it, and it gives your business a second page in search results.",
    tip: "Create a Page for your business, not a second personal profile.",
    minutes: 10,
  },
];

const SITE_IDS = new Set(LISTING_SITES.map((site) => site.id));

const US_STATES = new Set(
  ("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR " +
    "RI SC SD TN TX UT VT VA WA WV WI WY GU VI").split(" "),
);

/** Strips control characters and collapses whitespace. */
function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export type ListingsAddress = NonNullable<LocalListingsRecord["address"]>;
export type AddressField = "street" | "street2" | "city" | "state" | "zip";

export type AddressResult =
  | { ok: true; address: ListingsAddress }
  | { ok: false; field: AddressField; error: string };

/**
 * Validates the business address a loan officer wants on their listings. Directories
 * reject P.O. boxes for a business address, so those are refused here too.
 */
export function validateListingsAddress(input: Record<string, unknown>): AddressResult {
  const street = cleanText(input.street, 120);
  if (street.length < 4 || !/\d/.test(street) || !/\p{L}/u.test(street)) {
    return { ok: false, field: "street", error: "Enter your street address, for example 247 N L St." };
  }
  if (/\b(p\.?\s*o\.?\s*box|post office box)\b/i.test(street)) {
    return { ok: false, field: "street", error: "Directories don't accept a P.O. box. Use a street address." };
  }
  const street2 = cleanText(input.street2, 60);
  const city = cleanText(input.city, 60);
  if (city.length < 2 || !/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(city)) {
    return { ok: false, field: "city", error: "Enter your city." };
  }
  const state = cleanText(input.state, 2).toUpperCase();
  if (!US_STATES.has(state)) {
    return { ok: false, field: "state", error: "Choose your state." };
  }
  const zip = cleanText(input.zip, 10).slice(0, 5);
  if (!/^\d{5}$/.test(zip)) {
    return { ok: false, field: "zip", error: "Enter your 5-digit ZIP code." };
  }
  return { ok: true, address: { street, ...(street2 ? { street2 } : {}), city, state, zip } };
}

/** Keeps only known directory ids, once each, in checklist order. */
export function normalizeDoneIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const wanted = new Set(value.filter((id): id is string => typeof id === "string" && SITE_IDS.has(id)));
  return LISTING_SITES.filter((site) => wanted.has(site.id)).map((site) => site.id);
}

export function readLocalListings(userId: string): LocalListingsRecord | null {
  return readDb().localListings.find((record) => record.userId === userId) ?? null;
}

export function saveLocalListings(
  userId: string,
  update: { address?: ListingsAddress | null; hideAddress?: boolean; done?: string[]; waiting?: string[] },
  now = new Date().toISOString(),
): LocalListingsRecord {
  let saved: LocalListingsRecord | null = null;
  writeDb((db) => {
    let record = db.localListings.find((item) => item.userId === userId);
    if (!record) {
      record = { userId, hideAddress: false, done: [], updatedAt: now };
      db.localListings.push(record);
    }
    if (update.address === null) delete record.address;
    else if (update.address) record.address = update.address;
    if (typeof update.hideAddress === "boolean") record.hideAddress = update.hideAddress;
    if (update.done) record.done = normalizeDoneIds(update.done);
    if (update.waiting || record.waiting) {
      // A finished site is never still waiting.
      const done = new Set(record.done);
      record.waiting = normalizeDoneIds(update.waiting ?? record.waiting).filter((id) => !done.has(id));
    }
    record.updatedAt = now;
    saved = { ...record, done: [...record.done], ...(record.waiting ? { waiting: [...record.waiting] } : {}) };
  });
  return saved!;
}

/** One value the officer pastes into a directory, with the label the directory uses for it. */
export interface ListingDetail {
  id: string;
  label: string;
  value: string;
  note?: string;
}

/**
 * The exact details to paste into every directory, so the name, address and phone match
 * everywhere. Built only from the officer's saved profile and the address they entered.
 */
export function listingDetailsFor(input: {
  profile: OfficerProfileRecord;
  address?: ListingsAddress;
  hideAddress: boolean;
  website?: string;
}): ListingDetail[] {
  const { profile, address, hideAddress, website } = input;
  const details: ListingDetail[] = [
    {
      id: "name",
      label: "Business name",
      value: profile.fullName,
      note: "Your real name as licensed. Don't add words like \"best mortgage\": directories remove listings for it.",
    },
  ];
  if (profile.company) {
    details.push({ id: "company", label: "Company (if the form asks)", value: profile.company });
    details.push({
      id: "google-name",
      label: "Name on Google, if you represent one company",
      value: `${profile.company}: ${profile.fullName}`,
      note: "Google's format for a professional who represents a company. Check your company's marketing rules first.",
    });
  }
  details.push({ id: "category", label: "Category", value: "Mortgage broker", note: "Or \"Mortgage lender\" if that fits your company better." });
  details.push({ id: "phone", label: "Phone", value: formatUsPhone(profile.phone) });
  if (address) {
    details.push({ id: "street", label: "Street address", value: address.street });
    if (address.street2) details.push({ id: "street2", label: "Suite or unit", value: address.street2 });
    details.push({ id: "city", label: "City", value: address.city });
    details.push({ id: "state", label: "State", value: address.state });
    details.push({ id: "zip", label: "ZIP code", value: address.zip });
    if (hideAddress) {
      details.push({
        id: "service-area",
        label: "Service area",
        value: `${address.city}, ${address.state}`,
        note: "Choose to hide your street address where the form allows it, and list the cities you serve.",
      });
    }
  }
  if (website) details.push({ id: "website", label: "Website", value: website });
  details.push({ id: "description", label: "Description", value: listingDescription(profile) });
  return details;
}

/**
 * A short, factual business description followed by the same disclosure lines as the officer's
 * other public marketing: name and NMLS ID, company NMLS ID, each licensed state's required
 * lines (for example California DRE or DFPI wording), licensed states and Equal Housing.
 * No rates, promises or superlatives.
 */
export function listingDescription(profile: OfficerProfileRecord): string {
  const at = profile.company ? ` with ${profile.company}` : "";
  const sentence = `${profile.fullName} is a mortgage loan officer${at} helping home buyers and homeowners with purchase and refinance loans.`;
  const text = withMarketingDisclosures(
    sentence,
    {
      name: profile.fullName,
      nmlsId: profile.nmlsId,
      company: profile.company,
      companyNmlsId: profile.companyNmlsId,
      licenses: profile.licenses,
      equalHousing: profile.equalHousing,
    },
    "social_caption",
  ).text;
  // The shared helper prints the company NMLS ID only next to a company name. The company name
  // is optional in the profile, so keep the ID on its own when the name is blank.
  if (profile.companyNmlsId && !profile.company && !text.includes(`#${profile.companyNmlsId}`)) {
    return `${text}\nCompany NMLS #${profile.companyNmlsId}`;
  }
  return text;
}

/** "3 of 7" progress for the dashboard and the Visibility Score. */
export function listingsProgress(record: LocalListingsRecord | null): { done: number; total: number } {
  return { done: normalizeDoneIds(record?.done).length, total: LISTING_SITES.length };
}

/**
 * The paste-ready details for a signed-in officer, or null until their profile has a name,
 * NMLS ID and phone. The website is their live borrower page when they have one.
 */
export function listingDetailsForUser(userId: string, record: LocalListingsRecord | null): ListingDetail[] | null {
  const onboarding = readAgentOnboarding(userId);
  const profile = onboarding?.officerProfile;
  if (!profile?.fullName || !profile.nmlsId || !profile.phone) return null;
  const page = publicOfficerPageFor(onboarding);
  return listingDetailsFor({
    profile,
    address: record?.address,
    hideAddress: record?.hideAddress ?? false,
    website: page ? `${MARKETING_SITE_URL}${officerPagePath(page.slug)}` : undefined,
  });
}
