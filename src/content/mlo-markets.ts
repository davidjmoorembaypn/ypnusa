/**
 * Loan-officer-facing market pages (/loan-officers/<slug>). These target MLO search terms
 * ("mortgage leads for loan officers in Visalia", "loan officer marketing Visalia CA"), not
 * borrowers; borrower-facing local pages live in src/lib/local-seo.ts.
 *
 * To add a market (Tulare, Hanford, Kingsburg and Fresno are next), copy one entry and write
 * unique local copy. Keep every statement something you can stand behind: no invented
 * statistics, rankings or lead volumes. Titles ≤ 60 characters, descriptions ≤ 155.
 */
import { PAGE_SEO } from "@/lib/seo/page-seo";

/**
 * Federal loan figures shown on the pages built from hot-markets.json (src/content/hot-markets.ts).
 * Counts are home purchase plus refinance loans (cash-out included) closed in the metro area.
 */
export interface HotMarketFacts {
  /** 1 = fastest purchase and refinance growth among the comparable large metro areas. */
  rank: number;
  metroName: string;
  /** The metro's full data page, /markets/metro/<slug>. */
  metroPath: string;
  growth: number;
  purchaseGrowth: number;
  refiGrowth: number;
  loansNow: number;
  loansPrev: number;
  purchaseNow: number;
  refiNow: number;
}

export interface MloMarket {
  slug: string;
  city: string;
  stateCode: string;
  stateName: string;
  /** Left out for the metro-area markets, which span several counties. */
  county?: string;
  /** Residential delivery ZIP codes a loan officer would realistically claim in this market. */
  zipCodes: string[];
  /** Nearby communities worth naming so the page answers "near me" searches honestly. */
  nearby: string[];
  /** Full <title>, used as-is. */
  title: string;
  /** Meta description. */
  description: string;
  /** One line for the market's card on the /loan-officers hub. */
  cardBlurb: string;
  h1: string;
  intro: string;
  whyHere: string;
  latitude: number;
  longitude: number;
  /** Set only on the fastest-growing purchase and refinance markets. */
  hot?: HotMarketFacts;
}

export const MLO_MARKETS: readonly MloMarket[] = [
  {
    slug: "visalia-ca",
    city: "Visalia",
    stateCode: "CA",
    stateName: "California",
    county: "Tulare County",
    zipCodes: ["93277", "93291", "93292"],
    nearby: ["Tulare", "Exeter", "Farmersville", "Hanford", "Dinuba"],
    title: PAGE_SEO.visalia.title,
    description: PAGE_SEO.visalia.description,
    cardBlurb: "Visalia and Tulare County, with Tulare, Exeter and Hanford nearby.",
    h1: "Visalia loan officers: claim your ZIP code and let Cerebro work your borrowers",
    intro:
      "YPN USA was built in the Central Valley by a loan officer with 25+ years in production. In Visalia, that means one YPN USA loan officer per ZIP code, a local page for your market, and an AI assistant that answers borrower questions at any hour and hands the ready ones to you.",
    whyHere:
      "Visalia buyers often compare city neighborhoods with nearby towns and rural properties, so the first conversation matters. Cerebro captures the borrower's goal, timeline and price range up front and routes them to you, so you spend your time on the conversations that can close.",
    latitude: 36.3302,
    longitude: -119.2921,
  },
  {
    slug: "bakersfield-ca",
    city: "Bakersfield",
    stateCode: "CA",
    stateName: "California",
    county: "Kern County",
    zipCodes: ["93301", "93304", "93305", "93306", "93307", "93308", "93309", "93311", "93312", "93313", "93314"],
    nearby: ["Oildale", "Shafter", "Lamont", "Arvin", "Delano", "Tehachapi"],
    title: "Bakersfield Loan Officers: Local Leads & AI | YPN USA",
    description:
      "For Bakersfield and Kern County loan officers: claim a ZIP code, get a local page, and let Cerebro answer borrowers 24/7. Check yours free.",
    cardBlurb: "Bakersfield and Kern County, with Shafter, Delano and Tehachapi nearby.",
    h1: "Mortgage marketing for loan officers in Bakersfield, CA",
    intro:
      "In Bakersfield, YPN USA gives one loan officer per ZIP code a local page for their market and an AI assistant that answers borrower questions at any hour and hands the ready ones to you. Checking a ZIP code is free.",
    whyHere:
      "Kern County lending leans on purchase loans, and FHA and VA loans are a real share of it alongside conventional (the Kern County loan data report has the public figures). Cerebro asks each borrower about their goal, timeline and price range first, so you know which program conversation to have before you call.",
    latitude: 35.373,
    longitude: -119.019,
  },
  {
    slug: "san-luis-obispo-ca",
    city: "San Luis Obispo",
    stateCode: "CA",
    stateName: "California",
    county: "San Luis Obispo County",
    zipCodes: ["93401", "93405"],
    nearby: ["Morro Bay", "Pismo Beach", "Arroyo Grande", "Atascadero", "Paso Robles"],
    title: "San Luis Obispo Loan Officers: Local Leads & AI | YPN USA",
    description:
      "For San Luis Obispo County loan officers: claim a ZIP code, get a local page, and let Cerebro answer borrowers 24/7. Check yours free.",
    cardBlurb: "San Luis Obispo, with Morro Bay, Pismo Beach, Atascadero and Paso Robles nearby.",
    h1: "Mortgage marketing for loan officers in San Luis Obispo, CA",
    intro:
      "In San Luis Obispo, YPN USA gives one loan officer per ZIP code a local page for their market and an AI assistant that answers borrower questions at any hour and hands the ready ones to you. Checking a ZIP code is free.",
    whyHere:
      "San Luis Obispo is a college town on the Central Coast, and buyers here often weigh the city against the beach towns to the south and Atascadero and Paso Robles over the grade. Cerebro captures where each borrower is looking, their timeline and their price range up front, so your first call starts from their actual plan.",
    latitude: 35.283,
    longitude: -120.66,
  },
];

export function getMloMarket(slug: string): MloMarket | undefined {
  return MLO_MARKETS.find((market) => market.slug === slug);
}

/** Questions shown on every market page and the nationwide hub; also emitted as FAQPage JSON-LD. */
export function marketFaq(market?: MloMarket): Array<{ q: string; a: string }> {
  const place = market ? `${market.city}, ${market.stateCode}` : "your market";
  return [
    {
      q: `How do exclusive ZIP codes work in ${place}?`,
      a: "Each ZIP code can be held by one YPN USA loan officer at a time. Every paid plan (Pro $99, Growth $199, Exclusive $299 per month) includes one ZIP code, and borrower inquiries from YPN USA pages for that ZIP code route to you, not to another YPN USA loan officer. Exclusivity applies within YPN USA. Checking a ZIP code is free and does not reserve it; it locks at your first payment.",
    },
    {
      q: "What does Cerebro do for a loan officer?",
      a: "Cerebro is YPN USA's AI assistant. For you, it builds a growth plan for your market, surfaces who needs follow-up and drafts local marketing for your review. For your borrowers, it answers questions 24/7, qualifies the inquiry and hands the ready ones to you.",
    },
    {
      q: "Do I keep my leads if I change brokerages?",
      a: "Yes. Borrowers Cerebro captures for you are recorded under your account and stay yours on every plan, including if you move to another company.",
    },
    {
      q: "Is YPN USA a lender or a lead reseller?",
      a: "Neither. YPN USA provides marketing technology and territory tools to licensed mortgage loan officers. It does not make loans, and it does not resell the same lead to several loan officers. No results are guaranteed.",
    },
  ];
}
