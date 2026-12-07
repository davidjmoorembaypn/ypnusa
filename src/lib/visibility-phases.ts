/** The stages of the Google local checklist (no server imports, so client components can use it). */
export type VisibilityPhaseId = "foundation" | "gbp" | "reviews" | "listings" | "website";

/** The stages of the Google local checklist, in the order a loan officer should do them. */
export const VISIBILITY_PHASES: readonly { id: VisibilityPhaseId; title: string; why: string }[] = [
  { id: "foundation", title: "Set up your foundation", why: "Your ZIP code, profile and Cerebro settings." },
  { id: "gbp", title: "Build your Google Business Profile", why: "The profile Google shows in Maps and local results." },
  { id: "reviews", title: "Earn and answer Google reviews", why: "Reviews count most toward ranking in the local map pack." },
  { id: "listings", title: "Get listed everywhere borrowers look", why: "Free directory listings that match your Google details." },
  { id: "website", title: "Tune your website and borrower page", why: "So Google can tie your site to your city and ZIP code." },
];
