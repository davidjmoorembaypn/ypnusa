import { AUTHOR_ALTERNATE_NAMES, AUTHOR_NAME, AUTHOR_PROFILES, BOOK_AMAZON_URL, BOOK_TITLE, FOUNDER_OTHER_PROFILES } from "@/lib/author";
import { FOUNDER_LICENSE, type FounderLicense } from "@/lib/founder-license";
import { MARKETING_SITE_URL } from "@/lib/site";
import { FOUNDER_ID, ORGANIZATION_ID } from "@/lib/seo";

/**
 * The base Person JSON-LD for the founder: name, job title and company. His degree and, once
 * verified, his license are added by founderPersonJsonLd().
 */
export function founderCredentialJsonLd() {
  return {
    "@type": "Person",
    "@id": FOUNDER_ID,
    name: AUTHOR_NAME,
    alternateName: [...AUTHOR_ALTERNATE_NAMES],
    jobTitle: "Founder, YPN USA",
    worksFor: { "@id": ORGANIZATION_ID },
  };
}

/** His license as a credential node, only once src/lib/founder-license.ts has a verified number. */
export function founderLicenseCredentials(license: FounderLicense = FOUNDER_LICENSE) {
  if (!license.nmlsId) return [];
  return [
    {
      "@type": "EducationalOccupationalCredential",
      name: `NMLS Mortgage Loan Originator License #${license.nmlsId}`,
      credentialCategory: "license",
      identifier: license.nmlsId,
      url: license.nmlsUrl,
      recognizedBy: { "@type": "Organization", name: "Nationwide Multistate Licensing System (NMLS)" },
    },
  ];
}

/**
 * The full founder node (education, license once verified, profiles). Emitted on /about, in blog-post author
 * boxes and, inside a connected @graph, by AuthorReviewerCard on reviewed pages. Facts match the visible bio: 25+ years, over 1,000 home loans, Fresno State MBA.
 */
export function founderPersonJsonLd() {
  const base = founderCredentialJsonLd();
  return {
    "@context": "https://schema.org",
    ...base,
    url: `${MARKETING_SITE_URL}/about`,
    image: `${MARKETING_SITE_URL}/images/david-j-moore-mba.jpg`,
    jobTitle: "CEO & Founder, YPN USA",
    worksFor: [{ "@id": ORGANIZATION_ID }, { "@type": "Organization", name: "ToInvested.com" }],
    description:
      "Loan officer for 25+ years with over 1,000 home loans closed, formerly with Wells Fargo and JPMorgan Chase. Fresno State MBA.",
    alumniOf: { "@type": "CollegeOrUniversity", name: "California State University, Fresno" },
    hasCredential: [
      { "@type": "EducationalOccupationalCredential", name: "Master of Business Administration", credentialCategory: "degree" },
      ...founderLicenseCredentials(),
    ],
    sameAs: [...(FOUNDER_LICENSE.nmlsUrl ? [FOUNDER_LICENSE.nmlsUrl] : []), AUTHOR_PROFILES.orcid, AUTHOR_PROFILES.linkedin, AUTHOR_PROFILES.facebook, ...FOUNDER_OTHER_PROFILES],
  };
}

export interface ReviewedPage {
  /** Absolute canonical URL of the page. */
  url: string;
  name: string;
  /** True when the founder also wrote the page; false when he only reviewed it. */
  written?: boolean;
  /**
   * False when the founder wrote the page but there is no record that he reviewed it: the page
   * then names him as author only, with no reviewedBy (CLAUDE.md: only claim a review that happened).
   */
  reviewed?: boolean;
  /**
   * The @id of the node the page already emits for itself (its WebPage, Article, Report...). When
   * given, author and reviewer are attached to THAT node, so search engines merge them into one
   * entity instead of seeing a second, competing page node. Omit it only for a page with no node.
   */
  pageId?: string;
  /** The @type of that existing node. Defaults to WebPage. Must match what the page emits. */
  pageType?: string;
}

/**
 * One connected @graph for a reviewed page: the founder Person (the same @id the root layout uses,
 * so the two merge; the Organization is defined only in the root layout), his published book, and a
 * WebPage node that names him as author and reviewer. Every fact here is also visible on the page
 * (AuthorReviewerCard) or on /about.
 *
 * The book is its own Book node with `author`, not a `sameAs` of the person: sameAs means "the same
 * entity", and a book is not the person. The plain Amazon listing is used, never an affiliate link.
 */
export function authorReviewerGraphJsonLd(page: ReviewedPage) {
  const { "@context": _context, ...person } = founderPersonJsonLd();
  void _context;
  return {
    "@context": "https://schema.org",
    "@graph": [
      // The Organization is defined once, in the root layout (businessEntityJsonLd): this graph only
      // refers to it by @id, so a reviewed page never carries a second copy with a different type.
      person,
      {
        "@type": "Book",
        "@id": `${MARKETING_SITE_URL}/#book-top-9-online-real-estate-leads`,
        name: BOOK_TITLE,
        author: { "@id": FOUNDER_ID },
        url: BOOK_AMAZON_URL,
      },
      page.pageId
        ? {
            // Same @id and @type as the page's own node: this only adds the people to it.
            "@type": page.pageType ?? "WebPage",
            "@id": page.pageId,
            ...(page.written === false ? {} : { author: { "@id": FOUNDER_ID } }),
            ...(page.reviewed === false ? {} : { reviewedBy: { "@id": FOUNDER_ID } }),
            publisher: { "@id": ORGANIZATION_ID },
          }
        : {
            "@type": "WebPage",
            "@id": `${page.url}#webpage`,
            url: page.url,
            name: page.name,
            ...(page.written === false ? {} : { author: { "@id": FOUNDER_ID } }),
            ...(page.reviewed === false ? {} : { reviewedBy: { "@id": FOUNDER_ID } }),
            publisher: { "@id": ORGANIZATION_ID },
          },
    ],
  };
}
