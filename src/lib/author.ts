/** Public facts about the founder and book, shared by /about, /book and /consultation. */

export const AUTHOR_NAME = "David Jonathan Moore, MBA";

/** Other ways people write his name; schema.org alternateName on the founder node. */
export const AUTHOR_ALTERNATE_NAMES = ["David J. Moore, MBA", "David Moore, MBA", "David J. Moore", "David Jonathan Moore", "davidjmoorembaypn"] as const;

export const BOOK_TITLE = "Top 9 Online Real Estate Leads Even the Gurus Do Not Know About";

/** Cover artwork is titled "Top 9 Secret Online Real Estate Leads". */
export const BOOK_COVER_TITLE = "Top 9 Secret Online Real Estate Leads";

export const BOOK_AMAZON_URL =
  "https://www.amazon.ca/Online-Estate-Leads-Gurus-About/dp/1548169889";

/** David's newest book (Kindle, published Oct 31, 2026 by YPN USA). */
export const AI_BOOK = {
  shortTitle: "AI Powered Real Estate",
  title:
    "AI Powered Real Estate: 10 Secret AI-Powered Real Estate Tricks for Investors Who Want to Build Wealth in Today's Data-Driven Market",
  series: "AI Powered Real Estate Advantage",
  asin: "B0HPY5DNFX",
  datePublished: "2026-10-31",
  publisher: "YPN USA",
  /** Amazon Associates link (SiteStripe tag); pages using it show the associate disclosure. */
  url: "https://www.amazon.com/dp/B0HPY5DNFX?tag=amazondis04a9-20",
  cover: "/images/book-ai-powered-real-estate.webp",
  /** As listed on the Amazon page (Nov 2026). Update here if the price changes. */
  kindlePrice: "9.99",
  kindleUnlimited: true,
} as const;

/** "Kindle $9.99, or free with Kindle Unlimited" */
export const AI_BOOK_PRICE_LINE = `Kindle $${AI_BOOK.kindlePrice}${AI_BOOK.kindleUnlimited ? ", or free with Kindle Unlimited" : ""}`;

export const AMAZON_ASSOCIATE_DISCLOSURE = "As an Amazon Associate, YPN USA earns from qualifying purchases.";

export const BUSINESS_PHONE_E164 = "+15595120372";
export const BUSINESS_PHONE_DISPLAY = "(559) 512-0372";
export const BUSINESS_EMAIL = "support@ypnus.com";

// His license numbers live in src/lib/founder-license.ts, the one place to change them.

/** Optional external scheduler (Calendly, Google Calendar appointment page, etc.). */
export const BOOKING_URL = process.env.NEXT_PUBLIC_BOOKING_URL?.trim() || "";

export const AUTHOR_PROFILES = {
  linkedin: "https://www.linkedin.com/in/davidjmoorembaypninc/",
  facebook: "https://www.facebook.com/DavidjMooreMBA/about/",
  orcid: "https://orcid.org/0009-0008-8069-8897",
} as const;

/**
 * David's other public profiles, for schema.org sameAs on the founder node. Each address was
 * supplied by him and checked live on Dec 15, 2026, except the SaaSHub listing, confirmed live
 * and still linking to ypnus.com by the link engine's own check on Dec 26, 2026. Left out until
 * fixed: the Vimeo profile he listed (returned "not found").
 */
export const FOUNDER_OTHER_PROFILES = [
  "https://www.youtube.com/@DavidJMooreMBA-YPN",
  "https://www.youtube.com/@DavidJMooreYPNCEO",
  "https://www.youtube.com/@DavidMoore_MBA",
  "https://x.com/DavidMo89069997",
  "https://www.quora.com/profile/David-J-Moore-MBA",
  "https://gravatar.com/davidmortgage",
  "https://www.saashub.com/ypnus",
] as const;

/**
 * The company's own channels, for sameAs on the Organization node. The first two were checked
 * live on Dec 15, 2026; the SaaSHub listing was confirmed live and still linking to ypnus.com
 * by the link engine's own check on Dec 26, 2026. Left out until its display name is updated:
 * the company X account, which still shows a name the business no longer uses.
 */
export const BUSINESS_OTHER_PROFILES = [
  "https://www.youtube.com/@ypn-inc-loans-marketing",
  "https://www.tumblr.com/ypnpro",
  "https://www.saashub.com/ypnus",
] as const;

/**
 * What /media lists. Each address was supplied by David and fetched live on Dec 15, 2026.
 * Titles are ours; they describe what the link is and claim nothing about its content.
 * Waiting on an address before they can be added: the Real Estate Magazine interviews, the
 * Pinterest boards, a third book listing and the Vimeo profile.
 */
export const MEDIA_ARCHIVE = {
  featured: {
    title: "Adam Carolla podcast interview (2018)",
    note: "David's 2018 interview, on his founder channel.",
    href: "https://www.youtube.com/watch?v=o4AF5p-CK4c",
  },
  videos: [
    { title: "YPN USA on YouTube", note: "The main channel.", href: "https://www.youtube.com/@DavidJMooreMBA-YPN", cta: "Open the channel" },
    { title: "Founder channel", note: "Includes the 2018 interview above.", href: "https://www.youtube.com/@DavidJMooreYPNCEO", cta: "Open the channel" },
    { title: "Mortgage loans, real estate and marketing", note: "The YPN Inc channel.", href: "https://www.youtube.com/@ypn-inc-loans-marketing", cta: "Open the channel" },
    { title: "More videos from David", note: "A second personal channel.", href: "https://www.youtube.com/@DavidMoore_MBA", cta: "Open the channel" },
    { title: "7 Ways to Use Video to Sell Your House", note: "An earlier video, on Vimeo.", href: "https://vimeo.com/158976438", cta: "Watch on Vimeo" },
  ],
  investor: [
    { title: "Investing Success", note: "The ToInvested channel on YouTube.", href: "https://www.youtube.com/@Investingsuccess", cta: "Open the channel" },
    { title: "ToInvested.com", note: "Deal analysis tools for real estate investors.", href: "https://toinvested.com", cta: "Visit the site" },
  ],
} as const;
