/**
 * Google Business Profile playbook for loan officers.
 *
 * Built from published industry studies of thousands of Google Business Profiles
 * (reviews, posts, keywords, categories, photos) and from Google's own guidelines.
 * Those studies are observational: they show what top-ranked profiles have in common,
 * not what put them there. So every tip here is worded as "what the data supports",
 * never as a ranking promise.
 *
 * One source of truth for the dashboard card, the free GBP Optimizer page and the
 * prompts Cerebro and the optimizer use, so they all give the same advice.
 */

/** The first review goal. Studies found profiles under 20 reviews are skipped by many customers. */
export const GBP_REVIEW_GOAL = 20;

/** A posting rhythm that the data supports; posting more often than this showed no extra lift. */
export const GBP_POSTS_PER_MONTH = "4 to 5";

export interface GbpBasic {
  id: string;
  label: string;
}

/** The 8 basics a profile should have before anything fancier. */
export const GBP_BASICS: ReadonlyArray<GbpBasic> = [
  { id: "verified-address", label: "Verified business address (or service area)" },
  { id: "website", label: "Website link (your YPN USA borrower page works)" },
  { id: "description", label: "Business description filled in" },
  { id: "additional-category", label: "At least 1 additional category" },
  { id: "reviews-10", label: "10+ Google reviews" },
  { id: "photos-10", label: "10+ real photos" },
  { id: "directories-10", label: "Listed on 10+ directories with the same name, address and phone" },
  { id: "social-link", label: "At least 1 social profile linked" },
];

export interface GbpTip {
  id: string;
  title: string;
  tip: string;
}

/** Tips ordered by how much the data says they matter, strongest first. */
export const GBP_TIPS: ReadonlyArray<GbpTip> = [
  {
    id: "reviews",
    title: "Reviews matter most",
    tip: `Review count was the strongest factor the studies measured. Get to ${GBP_REVIEW_GOAL} first, then keep going. Send every closed client your direct review link (or QR code) right after closing.`,
  },
  {
    id: "steady-reviews",
    title: "Steady beats bursts",
    tip: "Ask a few clients every week. Reviews that arrive in big bursts are the ones Google removes most often, and most removed reviews were 5-star. Never buy reviews.",
  },
  {
    id: "rating",
    title: "Don't chase a perfect 5.0",
    tip: "A 4.9 with plenty of reviews did better than a thin 5.0. Ask every client, including the ones who might give you 4 stars.",
  },
  {
    id: "no-review-keywords",
    title: "Don't script your reviews",
    tip: "Asking clients to use keywords in reviews showed little or no benefit. Let them write in their own words.",
  },
  {
    id: "replies",
    title: "Reply to every review",
    tip: "Replies are for people, not the algorithm. Most borrowers expect a reply, so answer each one briefly and like a person, including the negative ones. Never share loan details in a reply.",
  },
  {
    id: "categories",
    title: "Pick categories carefully",
    tip: "Your primary category is one of the most important settings. Use Mortgage Broker or Mortgage Lender (whichever is accurate), then add relevant additional categories such as Loan Agency or Financial Consultant.",
  },
  {
    id: "keywords",
    title: "Keywords go in the description, not the name",
    tip: "Work your main service and city into the business description naturally. Never add keywords to your business name: it breaks Google's rules and can get the profile suspended.",
  },
  {
    id: "posts",
    title: "Post once a week",
    tip: `Profiles with recent posts did better than profiles with none, but posting more than ${GBP_POSTS_PER_MONTH} times a month showed no extra lift. Write for borrowers, not for search engines.`,
  },
  {
    id: "photos",
    title: "Keep adding real photos",
    tip: "Add photos of you, your team and your office over time. Skip geotagging or renaming files with keywords; the studies found no benefit.",
  },
  {
    id: "location",
    title: "Your ranking depends on where the searcher is",
    tip: "Google ranks local results partly by distance to the person searching. One search on your own phone near your office is not a fair check; you may rank well in one neighborhood and not the next.",
  },
];

/** Short reminder shown with the tips so nobody reads them as a guarantee. */
export const GBP_PLAYBOOK_NOTE =
  "Based on industry studies of thousands of Google Business Profiles. The data shows what top profiles have in common, not a guaranteed ranking.";

/** Rules for any AI prompt that drafts or audits a Google Business Profile. */
export function gbpPlaybookPromptRules(): string {
  return [
    "Follow what industry studies of thousands of Google Business Profiles support, and present it as what the data supports, not a guarantee:",
    `- Review count matters most. First goal: ${GBP_REVIEW_GOAL}+ reviews. Ask every closed client with a direct review link or QR code, a few each week, never in bursts. Never suggest buying, incentivizing or gating reviews.`,
    "- A 4.9 rating with many reviews does better than a thin 5.0, so ask every client, not only the happiest.",
    "- Never tell clients to put keywords in their reviews.",
    "- Reply to every review, briefly and like a person, for borrowers rather than for ranking. Never reveal loan details in a reply.",
    `- Post about once a week (${GBP_POSTS_PER_MONTH} posts a month); more than that showed no extra benefit.`,
    "- Put the main service and city naturally in the business description. Never put keywords in the business name (against Google's guidelines; can get the profile suspended).",
    "- Use an accurate primary category (Mortgage Broker or Mortgage Lender) plus relevant additional categories.",
    "- Keep adding real photos (the officer, team, office). No geotagging or keyword file-name tricks.",
    "- Ranking depends on where the searcher is; one phone search near the office is not a fair check.",
    `- The 8 basics: ${GBP_BASICS.map((basic) => basic.label.toLowerCase()).join("; ")}.`,
  ].join("\n");
}
