/** Owner-supplied text for /investors (December 2026). Any change to terms or the notice needs the owner's approval. */
export const INVESTORS_PATH = "/investors";
export const INVESTORS_TITLE = "For Investors | YPN USA";
export const INVESTORS_DESCRIPTION = "How YPN USA works, the planned seed raise and use of funds, and how to apply for a conversation with the founder.";
export const INVESTORS_HEADLINE = "Invest in the turnkey growth platform for mortgage, real estate, and insurance professionals.";

/** Verbatim. Must stay visible on the page. */
export const INVESTORS_NOTICE =
  "This page is for informational purposes only and is not an offer to sell or a solicitation of an offer to buy any security. Any investment will be made only under definitive documents, to qualified investors, in compliance with applicable securities laws. Forward-looking statements and projections are scenario models, not guarantees of future results. No return of capital or profit is promised or guaranteed.";

export const WHY_NOW = [
  ["The product is built", "The platform is live and ready to launch to a wider market."],
  ["Territories are open", "Almost every ZIP code territory is still unclaimed."],
  ["One seat per ZIP code, per profession", "Loan officers today. Real estate agents and insurance agents are planned next."],
  ["Designed for a low cost to serve", "AI-assisted content, website delivery and onboarding automation do work that would otherwise take staff."],
] as const;

export const RAISE = [
  ["Target raise", "$350,000"],
  ["Minimum to close", "$250,000"],
  ["Maximum", "$500,000"],
] as const;

export const USE_OF_FUNDS = [
  [40, "Subscriber acquisition and affiliate program"],
  [25, "Product and turnkey onboarding automation"],
  [20, "Sales and support"],
  [10, "Real estate vertical launch"],
  [5, "Legal, compliance and reserve"],
] as const;

/** Shown in the progress tracker. A raised amount goes here only when the owner supplies a verified number. */
export const SEED_STATUS = "$350,000 target - applications open";
export const MRR_MILESTONE_DOLLARS = 5000;
export const TRACKER_UNAVAILABLE = "Tracker updating - check back shortly";

export const INVESTMENT_RANGES = ["Under $25,000", "$25,000 to $50,000", "$50,000 to $100,000", "$100,000 to $250,000", "Over $250,000"] as const;
export const INVESTOR_MESSAGE_MAX = 3000;
