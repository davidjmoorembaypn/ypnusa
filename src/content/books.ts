/**
 * David's books as listed on Amazon. Titles and ASINs were supplied by the owner (December 2026).
 * Each blurb stays with what the title says the book is about; never describe contents, results
 * or reviews that nobody has checked. `topic` is the plain search phrase for the book.
 */
export interface BookEntry {
  title: string;
  asin: string;
  topic: string;
  blurb: string;
  /** Our own page about the book, when there is one. */
  page?: { href: string; label: string };
}

export const BOOKS: readonly BookEntry[] = [
  {
    title: "The AI Real Estate Advantage",
    asin: "B0HW77PL85",
    topic: "AI scripts for real estate agents and AI prompts for loan officers",
    blurb: "Scripts, prompts and follow-up workflows for agents and mortgage loan officers who use AI for real estate lead generation and want a steady mortgage lead follow-up system.",
    page: { href: "/book/ai-real-estate-advantage", label: "What the book covers" },
  },
  {
    title: "AI Powered Real Estate",
    asin: "B0HPY5DNFX",
    topic: "AI tools for real estate investing",
    blurb: "Ten techniques for investors, including how to use AI to buy real estate and check a deal before making an offer.",
  },
  {
    title: "Top 9 Secret Online Real Estate Leads",
    asin: "B074CR6WLL",
    topic: "Online real estate lead generation",
    blurb: "Nine online lead sources for real estate agents, including low-cost ones.",
    page: { href: "/real-estate-leads", label: "Read about real estate leads" },
  },
  {
    title: "How to Generate Real Estate Leads in a Low-Inventory Market",
    asin: "B072QDMNY2",
    topic: "Real estate leads in a low-inventory market",
    blurb: "A guide for agents on how to find leads as a Realtor when few homes are for sale.",
  },
  {
    title: "Insider Networking Strategies for Real Estate Agents and Loan Officers",
    asin: "B018NZK5OY",
    topic: "Loan officer referral partners",
    blurb: "Networking strategies for agents and loan officers who want referral partners and a real estate agent referral pipeline.",
    page: { href: "/topics/realtor-referral-partnerships", label: "More on agent partnerships" },
  },
];

export const amazonUrl = (asin: string) => `https://www.amazon.com/dp/${asin}?tag=amazondis04a9-20`;
