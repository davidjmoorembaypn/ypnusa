import { withMarketingDisclosures } from "@/lib/compliance/guardrails";
import { readAgentOnboarding, readDb } from "@/lib/db";
import { LISTING_SITES, listingDescription, type ListingsAddress } from "@/lib/local-listings";
import { formatUsPhone, officerPagePath, publicOfficerPageFor } from "@/lib/officer-profile";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { LocalListingsRecord, OfficerProfileRecord } from "@/lib/types";

/**
 * Cerebro's done-for-you listing packs. For each free directory, Cerebro fills in every answer
 * the sign-up form asks for, in the order the form asks, sized to that site's limits (Google's
 * 750-character description, Facebook's 101-character bio), with the NMLS ID and Equal Housing
 * wording already in. The officer only does what a site requires from the business owner:
 * sign in with their own account and enter the code the site sends.
 *
 * None of these seven sites lets a third party create a listing for someone else without the
 * owner's own account and verification, so nothing here signs up, submits or posts anywhere.
 */

export interface PackField {
  /** The words the site's form uses for this question. */
  label: string;
  value: string;
  note?: string;
  /** True for a question answered by picking on the site's form (a list, Yes or No), not by pasting. */
  choose?: boolean;
}

/** One "I'm stuck" question and Cerebro's ready answer, so the usual problems need no typing or waiting. */
export interface ListingHelp {
  question: string;
  answer: string;
}

export interface ListingPack {
  siteId: string;
  siteName: string;
  url: string;
  /** Minutes the officer's own part takes, with Cerebro's answers ready. */
  minutes: number;
  /** Cerebro's answers, in the order the site asks. */
  fields: PackField[];
  /** Only what the business owner must do themselves, one step a line. */
  yourPart: string[];
  /** True when the site copies another listing, so there is nothing to paste. */
  imports?: boolean;
  /** Ready answers to the problems people hit on this site. */
  help: ListingHelp[];
  /** One line from Cerebro about this site for this officer, when there is something to say. */
  cerebroNote?: string;
  /** True when Cerebro suggests skipping this site for this officer. */
  optional?: boolean;
  done: boolean;
}

/** Google Business Profile's limit for the "From the business" description. */
export const GOOGLE_DESCRIPTION_MAX = 750;
/** Facebook Page bio limit. */
export const FACEBOOK_BIO_MAX = 101;

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function clock(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
}

/** A window's start in the officer's own time zone: local weekday and minutes after midnight. */
function toLocal(dow: number, utcMinutes: number, timeZone: string, now: Date): { dow: number; minutes: number } | null {
  // The coming week's day with this weekday, at the window's UTC time, so daylight time is current.
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  base.setUTCDate(base.getUTCDate() + ((dow - base.getUTCDay() + 7) % 7));
  const at = new Date(base.getTime() + utcMinutes * 60_000);
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    const localDow = DAY_NAMES.indexOf(get("weekday"));
    if (localDow < 0) return null;
    return { dow: localDow, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
  } catch {
    return null;
  }
}

/**
 * Business hours from the officer's booking availability, in their own time zone, with days that
 * share the same hours grouped ("Mon-Fri 9 AM-5 PM"). The availability is stored in UTC, so without
 * the officer's time zone, or with nothing set, it says "By appointment" rather than guess.
 */
export function hoursFromWindows(
  windows: ReadonlyArray<{ dow: number; startMin: number; endMin: number }> | undefined,
  timeZone?: string,
  now = new Date(),
): string {
  if (!timeZone) return "By appointment";
  // Each day keeps its own open intervals, so closed hours between two windows stay closed.
  const byDay = new Map<number, Array<{ start: number; end: number }>>();
  for (const window of windows ?? []) {
    if (!Number.isInteger(window.dow) || window.dow < 0 || window.dow > 6) continue;
    if (!(window.endMin > window.startMin)) continue;
    const local = toLocal(window.dow, window.startMin, timeZone, now);
    if (!local) return "By appointment";
    // A window that runs past local midnight continues on the next day.
    let day = local.dow;
    let start = local.minutes;
    let remaining = window.endMin - window.startMin;
    while (remaining > 0) {
      const end = Math.min(24 * 60, start + remaining);
      byDay.set(day, [...(byDay.get(day) ?? []), { start, end }]);
      remaining -= end - start;
      day = (day + 1) % 7;
      start = 0;
    }
  }
  if (!byDay.size) return "By appointment";
  // Monday first, Sunday last, the way listing forms show the week.
  const order = [1, 2, 3, 4, 5, 6, 0];
  const runs: Array<{ from: number; to: number; hours: string }> = [];
  for (const dow of order) {
    const intervals = byDay.get(dow);
    if (!intervals) continue;
    const merged: Array<{ start: number; end: number }> = [];
    for (const interval of [...intervals].sort((a, b) => a.start - b.start)) {
      const last = merged[merged.length - 1];
      if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
      else merged.push({ ...interval });
    }
    const hours = merged.map((interval) => `${clock(interval.start)}-${clock(interval.end)}`).join(" and ");
    const last = runs[runs.length - 1];
    const previousDow = last ? order[order.indexOf(dow) - 1] : undefined;
    if (last && last.hours === hours && last.to === previousDow) last.to = dow;
    else runs.push({ from: dow, to: dow, hours });
  }
  return runs
    .map((run) => `${run.from === run.to ? DAY_NAMES[run.from] : `${DAY_NAMES[run.from]}-${DAY_NAMES[run.to]}`} ${run.hours}`)
    .join(", ");
}

/**
 * Fits the listing description into a site's limit without ever dropping the disclosures:
 * the opening sentence is shortened first, then left out.
 */
export function fitDescription(profile: OfficerProfileRecord, max: number): string {
  const full = listingDescription(profile);
  if (full.length <= max) return full;
  // The disclosures always come from the full profile, so the company name and its NMLS ID stay.
  const disclosures = withMarketingDisclosures(
    "",
    {
      name: profile.fullName,
      nmlsId: profile.nmlsId,
      company: profile.company,
      companyNmlsId: profile.companyNmlsId,
      licenses: profile.licenses,
      equalHousing: profile.equalHousing,
    },
    "social_caption",
  ).text.trim();
  const companyId = profile.companyNmlsId && !profile.company && !disclosures.includes(`#${profile.companyNmlsId}`) ? `\nCompany NMLS #${profile.companyNmlsId}` : "";
  const tail = `${disclosures}${companyId}`;
  for (const opener of ["Mortgage loan officer helping home buyers and homeowners with purchase and refinance loans.", "Mortgage loan officer."]) {
    const text = `${opener}\n\n${tail}`;
    if (text.length <= max) return text;
  }
  return tail.slice(0, max);
}

/** A bio for Facebook's 101-character limit: what they do, the NMLS ID and Equal Housing. */
export function shortBio(profile: OfficerProfileRecord): string {
  const housing = profile.equalHousing === "lender" ? "Equal Housing Lender" : "Equal Housing Opportunity";
  const options = [
    `Mortgage loan officer${profile.company ? ` with ${profile.company}` : ""}. NMLS #${profile.nmlsId}. ${housing}.`,
    `Mortgage loan officer. NMLS #${profile.nmlsId}. ${housing}.`,
    `Mortgage loan officer. NMLS #${profile.nmlsId}.`,
  ];
  return options.find((text) => text.length <= FACEBOOK_BIO_MAX) ?? options[options.length - 1];
}

export interface PackFacts {
  profile: OfficerProfileRecord;
  address?: ListingsAddress;
  hideAddress: boolean;
  website?: string;
  hours: string;
}

function addressLine(address: ListingsAddress): string {
  return `${address.street}${address.street2 ? `, ${address.street2}` : ""}, ${address.city}, ${address.state} ${address.zip}`;
}

/** The location answers, which depend on whether the officer works from home. */
function locationFields(facts: PackFacts, style: "google" | "plain"): PackField[] {
  const { address, hideAddress } = facts;
  if (!address) return [{ label: "Address", value: "Add your business address at the top of this page first", note: "Every listing needs the same address." }];
  const area = `${address.city}, ${address.state}`;
  if (hideAddress) {
    const fields: PackField[] = [];
    if (style === "google") fields.push({ label: "Do you want to add a location customers can visit?", value: "No", choose: true });
    fields.push({ label: "Address (kept private)", value: addressLine(address), note: "Some sites ask for it to verify you. Choose to hide it wherever the form offers." });
    fields.push({ label: "Service area", value: area, note: "Add other cities you serve if you like." });
    return fields;
  }
  const fields: PackField[] = [];
  if (style === "google") fields.push({ label: "Do you want to add a location customers can visit?", value: "Yes", choose: true });
  fields.push({ label: "Street address", value: address.street });
  if (address.street2) fields.push({ label: "Suite or unit", value: address.street2 });
  fields.push({ label: "City", value: address.city }, { label: "State", value: address.state, choose: true }, { label: "ZIP code", value: address.zip });
  return fields;
}

/** The two listings that matter first. The rest are offered as extras, never as a wall of seven. */
export const MAIN_LISTING_IDS: readonly string[] = ["google", "bing"];

const ALREADY_THERE: ListingHelp = {
  question: "My business is already there",
  answer: "Good, that saves time. Pick it and choose to claim it. Don't make a second one: two listings for one business confuse people and the site may remove both.",
};
const NO_CODE: ListingHelp = {
  question: "The code didn't come",
  answer: "Check your spam folder and that the phone or email on the form is right, then ask the site to send it again. Still nothing? Tap \"I'm waiting for a code\" and come back later. Your place is saved.",
};
const WANTS_MONEY: ListingHelp = {
  question: "It asks me to pay",
  answer: "You don't need to. Look for a small \"skip\", \"not now\" or \"free\" link and keep going. The free listing is all you need.",
};

/**
 * Google's facts come from its Business Profile Help page "Verify your business" (read 2026-12-31):
 * Google picks the method, most postcards arrive within 14 days, editing the name, address or
 * category or asking for a new card cancels the first one, and a review takes up to 5 business days.
 * What the video must show, the 3-day ownership reply and Bing's import steps come from third-party
 * guides (rectangled.io, daltonluka.com), not from Google or Microsoft: recheck them if they drift.
 */
function helpFor(siteId: string, hideAddress: boolean): ListingHelp[] {
  switch (siteId) {
    case "google":
      return [
        {
          question: "The code didn't come",
          answer:
            "By text or call: use a phone you answer yourself, because an office phone menu can't take the code, then ask Google to send it again. By email: check spam. By postcard: most arrive within 14 days. While you wait, don't change your name, address or category and don't ask for another card, because that cancels the first one. Tap \"I'm waiting for a code\" and your place is saved.",
        },
        {
          question: "It wants a video",
          answer: `Google chooses this and it can't be switched. Use your phone and record one video, at least 30 seconds, without stopping. Show 1) ${hideAddress ? "a street sign near your home" : "the street sign or the front of your office"}, 2) your business cards or work materials, 3) something that shows it's your business, like a permit or a bill with your business name. Keep bank, tax and ID numbers and other people's faces out of it.`,
        },
        {
          question: "My business is already there",
          answer:
            "Pick it instead of making a second one. If Google says someone else manages it, tap Request access. That person gets an email and has 3 days to answer. If they don't, Google may let you claim it.",
        },
        { question: "It says it's being reviewed", answer: "That's normal and there is nothing to do. Google's check can take up to 5 business days. Tap \"I'm waiting for a code\" and come back when Google emails you." },
      ];
    case "bing":
      return [
        {
          question: "The import didn't work",
          answer: "Sign in with the same Google account you used for your Google listing, and make sure Google has finished verifying it. If it still fails, open \"See all my answers\" below and paste them into Bing's form instead.",
        },
        {
          question: "It wants to verify me",
          answer: "Pick phone or email if Bing offers it, because those are quickest. If a postcard is the only choice, it can take about two weeks: tap \"I'm waiting for a code\" and your place is saved.",
        },
        ALREADY_THERE,
      ];
    default:
      return siteId === "facebook" ? [ALREADY_THERE, WANTS_MONEY] : [NO_CODE, ALREADY_THERE, WANTS_MONEY];
  }
}

/** Cerebro's answers for one site, in the order its sign-up form asks. */
export function buildListingPack(siteId: string, facts: PackFacts, done: ReadonlySet<string>): ListingPack | null {
  const site = LISTING_SITES.find((item) => item.id === siteId);
  if (!site) return null;
  const { profile, website, hours, hideAddress } = facts;
  const name = profile.fullName;
  const phone = formatUsPhone(profile.phone);
  const description = fitDescription(profile, GOOGLE_DESCRIPTION_MAX);
  const withWebsite = (fields: PackField[]): PackField[] => (website ? [...fields, { label: "Website", value: website }] : fields);
  const base = { siteId: site.id, siteName: site.name, url: site.url, done: done.has(site.id), help: helpFor(site.id, hideAddress) };

  switch (site.id) {
    case "google":
      return {
        ...base,
        minutes: 10,
        fields: [
          { label: "Business name", value: name, note: profile.company ? `If you represent only ${profile.company}, Google's format is "${profile.company}: ${name}". Check your company's marketing rules first.` : "Your name as licensed, with nothing added." },
          { label: "Business category", value: "Mortgage broker", note: "Or \"Mortgage lender\" if that fits your company better." },
          ...locationFields(facts, "google"),
          { label: "Phone number", value: phone },
          ...withWebsite([]),
          { label: "Business description", value: description, note: `Fits Google's ${GOOGLE_DESCRIPTION_MAX}-character limit.` },
          { label: "Hours", value: hours, choose: true },
        ],
        yourPart: [
          "Tap Open Google and sign in with the Google account that should own your listing.",
          "Paste Cerebro's answers in order.",
          "Verify: Google sends a code by text or email, or asks for a short video or a postcard. Enter it when it comes.",
        ],
        cerebroNote: "Start here. Your listing on Bing can copy this one, which saves you retyping.",
      };
    case "bing":
      return {
        ...base,
        minutes: done.has("google") ? 3 : 10,
        ...(done.has("google") ? { imports: true } : {}),
        fields: [
          { label: "Business name", value: name },
          { label: "Category", value: "Mortgage Brokers" },
          ...locationFields(facts, "plain"),
          { label: "Phone", value: phone },
          ...withWebsite([]),
          { label: "Description", value: description },
          { label: "Hours", value: hours, choose: true },
        ],
        yourPart: done.has("google")
          ? [
              "Tap Open Bing and sign in with the same Google account as your Google listing.",
              "Choose Import from Google Business Profile, pick your listing and confirm. Bing copies everything.",
              "If Bing asks you to verify, choose phone or email and enter the code. It may not ask.",
            ]
          : [
              "Tap Open Bing and sign in with a Microsoft or Google account.",
              "Paste Cerebro's answers in order.",
              "Verify by the phone call, text or email Bing offers and enter the code.",
            ],
        cerebroNote: done.has("google") ? "Your Google listing is done, so this is a 3-minute import." : "Do Google first and this becomes a 3-minute import.",
      };
    case "apple":
      return {
        ...base,
        minutes: 10,
        optional: hideAddress,
        fields: [
          { label: "Business name", value: name },
          { label: "Category", value: "Mortgage Broker" },
          ...locationFields(facts, "plain"),
          { label: "Phone", value: phone },
          ...withWebsite([]),
          { label: "About", value: description },
          { label: "Hours", value: hours, choose: true },
        ],
        yourPart: [
          "Tap Open Apple and sign in with your Apple Account.",
          "Paste Cerebro's answers in order.",
          "Verify with your company's EIN or D-U-N-S number, your website, a business document or Apple's phone call.",
        ],
        cerebroNote: hideAddress
          ? "Apple only lists places customers can visit. You work from home, so you can skip this one."
          : undefined,
      };
    case "data-axle":
      return {
        ...base,
        minutes: 8,
        fields: [
          { label: "Search for your business", value: `${name} ${phone}` },
          { label: "Business name", value: name },
          ...locationFields(facts, "plain"),
          { label: "Phone", value: phone },
          ...withWebsite([]),
          { label: "Category", value: "Mortgage Brokers" },
          { label: "Description", value: description },
          { label: "Hours", value: hours, choose: true },
        ],
        yourPart: [
          "Tap Open Data Axle and search with Cerebro's first answer. Claim your business if it shows, or choose to add it.",
          "Create the free account with your email and paste Cerebro's answers.",
          "Skip any paid upgrade. The free listing is all you need.",
        ],
      };
    case "foursquare":
      return {
        ...base,
        minutes: 5,
        fields: [
          { label: "Name", value: name },
          { label: "Category", value: "Financial Service", note: "Or the closest match the form offers." },
          ...locationFields(facts, "plain"),
          { label: "Phone", value: phone },
          ...withWebsite([]),
        ],
        yourPart: [
          "Tap Open Foursquare and sign in, or make a free account.",
          "Add a new place and paste Cerebro's answers.",
          "Skip the paid $20 claim. Adding the place is free and is what counts.",
        ],
      };
    case "yelp":
      return {
        ...base,
        minutes: 8,
        fields: [
          { label: "Business name", value: name },
          ...locationFields(facts, "plain"),
          { label: "Phone", value: phone },
          ...withWebsite([]),
          { label: "Categories", value: "Mortgage Brokers", note: "Add \"Mortgage Lenders\" too if it fits." },
          { label: "Specialties", value: description },
          { label: "Hours", value: hours, choose: true },
        ],
        yourPart: [
          "Tap Open Yelp, search for your name and claim it, or add your business if it isn't there.",
          "Create your free business account and paste Cerebro's answers.",
          "Answer Yelp's verification call or text with the code. Yelp's ads are optional; skip them.",
        ],
      };
    case "facebook":
      return {
        ...base,
        minutes: 5,
        fields: [
          { label: "Page name", value: name },
          { label: "Category", value: "Mortgage Brokers" },
          { label: "Bio", value: shortBio(profile), note: `Fits Facebook's ${FACEBOOK_BIO_MAX}-character bio.` },
          ...withWebsite([]),
          { label: "Phone", value: phone },
          ...locationFields(facts, "plain"),
          { label: "Hours", value: hours, choose: true },
          { label: "About (details)", value: description },
        ],
        yourPart: [
          "Tap Open Facebook while signed in to your own Facebook.",
          "Create the Page and paste Cerebro's answers. No verification code is needed.",
        ],
        cerebroNote: "This makes a business Page, not a second personal profile.",
      };
    default:
      return null;
  }
}

export function buildListingPacks(facts: PackFacts, doneIds: readonly string[]): ListingPack[] {
  const done = new Set(doneIds);
  return LISTING_SITES.map((site) => buildListingPack(site.id, facts, done)).filter((pack): pack is ListingPack => pack !== null);
}

/** The next site to do: the first one not done, skipping ones Cerebro marked optional for them. */
export function nextListingPack(packs: readonly ListingPack[]): ListingPack | null {
  return packs.find((pack) => !pack.done && !pack.optional) ?? packs.find((pack) => !pack.done) ?? null;
}

/** The question on the page right now, for Cerebro: only a real site and one of its own form labels. */
export function listingStepNote(siteId: unknown, label: unknown, packs: readonly ListingPack[]): string {
  const pack = packs.find((item) => item.siteId === siteId);
  if (!pack) return "";
  const field = pack.fields.find((item) => item.label === label);
  return [
    `\nRIGHT NOW the officer is on the Free listings page setting up ${pack.siteName} (site id "${pack.siteId}")${field ? `, at the form's "${field.label}" question; Cerebro's answer for it is ${JSON.stringify(field.value)}` : ""}.`,
    "They are not technical and are switching between two windows. Answer about this site first, in at most three short sentences with one next action, in everyday words. Don't restart the site from the top or repeat answers the page already shows. Never guess what the site's screen looks like: if you can't tell, ask them to paste the words they see. If the form asks for a Social Security number, date of birth or bank details, tell them never to type it in this chat.",
  ].join("\n");
}

/** "Label: value" lines, for one Copy all tap. */
export function packAsText(pack: ListingPack): string {
  return pack.fields.map((field) => `${field.label}: ${field.value}`).join("\n");
}

/**
 * The facts for a signed-in officer, or null until their profile has a name, NMLS ID and phone.
 * Hours come from their booking availability; the website is their live YPN USA page.
 */
export function packFactsForUser(userId: string, record: LocalListingsRecord | null): PackFacts | null {
  const onboarding = readAgentOnboarding(userId);
  const profile = onboarding?.officerProfile;
  if (!profile?.fullName || !profile.nmlsId || !profile.phone) return null;
  const email = onboarding?.email?.trim().toLowerCase();
  const officer = email ? readDb().loanOfficers.find((item) => item.email.trim().toLowerCase() === email) : undefined;
  const page = publicOfficerPageFor(onboarding);
  return {
    profile,
    address: record?.address,
    hideAddress: record?.hideAddress ?? false,
    website: page ? `${MARKETING_SITE_URL}${officerPagePath(page.slug)}` : undefined,
    hours: hoursFromWindows(officer?.weeklyWindows, officer?.calendarTimeZone),
  };
}
