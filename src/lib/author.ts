/** Public facts about the founder and book, shared by /about, /book and /consultation. */

export const AUTHOR_NAME = "David J. Moore, MBA";

/** Other ways people write his name; schema.org alternateName on the founder node. */
export const AUTHOR_ALTERNATE_NAMES = ["David Jonathan Moore, MBA", "David Moore, MBA", "David J. Moore", "davidjmoorembaypn"] as const;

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

export const NMLS_ID = "787257";
export const NMLS_CONSUMER_ACCESS_URL = `https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/${NMLS_ID}`;

/** Optional external scheduler (Calendly, Google Calendar appointment page, etc.). */
export const BOOKING_URL = process.env.NEXT_PUBLIC_BOOKING_URL?.trim() || "";

export const AUTHOR_PROFILES = {
  linkedin: "https://www.linkedin.com/in/davidjmoorembaypninc/",
  facebook: "https://www.facebook.com/DavidjMooreMBA/about/",
  orcid: "https://orcid.org/0009-0008-8069-8897",
} as const;

/**
 * David's other public profiles, for schema.org sameAs on the founder node. Each address was
 * supplied by him and checked live on Dec 15, 2026. Left out until fixed: the Vimeo profile he
 * listed (returned "not found").
 */
export const FOUNDER_OTHER_PROFILES = [
  "https://www.youtube.com/@DavidJMooreMBA-YPN",
  "https://www.youtube.com/@DavidJMooreYPNCEO",
  "https://www.youtube.com/@DavidMoore_MBA",
  "https://x.com/DavidMo89069997",
  "https://www.quora.com/profile/David-J-Moore-MBA",
  "https://gravatar.com/davidmortgage",
] as const;

/**
 * The company's own channels, for sameAs on the Organization node. Checked live on Dec 15, 2026.
 * Left out until its display name is updated: the company X account, which still shows a name
 * the business no longer uses.
 */
export const BUSINESS_OTHER_PROFILES = [
  "https://www.youtube.com/@ypn-inc-loans-marketing",
  "https://www.tumblr.com/ypnpro",
] as const;
