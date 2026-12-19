/** The homepage demo's tap-to-start borrowers. The owner can reword or hide them at /admin/cerebro-settings. */
export type HandoffKey = "goal" | "program" | "priceRange" | "area" | "timeline";
export type Handoff = Partial<Record<HandoffKey, string>>;

export interface DemoScenario {
  id: string;
  label: string;
  /** The borrower's opening line, sent to the live demo when the button is tapped. */
  opener: string;
  /** Shown only when the live demo can't answer: a made-up example of the same conversation. */
  sample?: { reply: string; handoff: Handoff; followUp: string };
}

export const DEMO_SCENARIOS: readonly DemoScenario[] = [
  {
    id: "fha",
    label: "FHA First-Time Buyer",
    opener: "We've never bought a home and don't have much saved. We're looking around $380,000 in Visalia and want to move by summer. Can we buy this year?",
    sample: {
      reply:
        "Many first-time buyers look at FHA loans, which are designed for smaller down payments. Your loan officer will confirm what fits you. Is this your first home, and is it OK for them to reach out tomorrow?",
      handoff: { goal: "First home purchase", program: "FHA", priceRange: "About $380,000", area: "Visalia, CA", timeline: "By summer" },
      followUp: "Hi, this is [Your Name], your local loan officer. Thanks for asking about a first home in Visalia. Do you have 15 minutes today to go over your options?",
    },
  },
  {
    id: "va",
    label: "VA Zero-Down Inquiry",
    opener: "I served six years in the Army. Somebody told me I can buy with nothing down. I'm renting in Clovis and my lease ends in about 90 days. Thinking $450,000.",
    sample: {
      reply:
        "Thank you for your service. VA loans are a benefit for eligible veterans and service members, and many are made with no down payment. Your loan officer will check your eligibility. Do you have your Certificate of Eligibility yet?",
      handoff: { goal: "Purchase, currently renting", program: "VA", priceRange: "About $450,000", area: "Clovis, CA", timeline: "About 90 days" },
      followUp: "Hi, this is [Your Name], your local loan officer. Thank you for your service. I can help you request your Certificate of Eligibility. OK if I call after 4 today?",
    },
  },
  {
    id: "dscr",
    label: "DSCR Real Estate Investor",
    opener: "I own two rentals and I'm self-employed, so my tax returns make it hard. I want a duplex in Fresno around $520,000 in the next 30 days. Any options?",
    sample: {
      reply:
        "Some investors use DSCR loans, where the lender looks mainly at the property's rental income compared with its payment. Your loan officer will tell you what's available. What rent do you expect the duplex to bring in?",
      handoff: { goal: "Investment purchase (third rental)", program: "DSCR", priceRange: "About $520,000", area: "Fresno, CA", timeline: "Next 30 days" },
      followUp: "Hi, this is [Your Name], your local loan officer. I work with investors on DSCR and other options. Can I call you tomorrow morning about the Fresno duplex?",
    },
  },
  {
    id: "heir",
    label: "Inherited Home — Sibling Buyout",
    opener: "My mom passed away and left her Dinuba house to me and my two brothers. I want to keep it and pay them their shares. It's worth about $420,000 and there's still a small mortgage. Where do I start?",
    sample: {
      reply:
        "I'm sorry about your mom. Heirs in your spot often look at a refinance that pays off the old loan and pays the other heirs their shares, and your loan officer will go over what fits. An attorney should handle the title and probate questions. Is the home in your names yet, and will you live there?",
      handoff: { goal: "Buy out two siblings, keep inherited home", program: "Refinance (heir buyout)", priceRange: "Home worth about $420,000", area: "Dinuba, CA" },
      followUp: "Hi, this is [Your Name], your local loan officer. I'm sorry for your loss. When you're ready, I can walk you through how a sibling buyout loan works. Is there a good time to call this week?",
    },
  },
];
