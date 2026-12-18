/**
 * The heading over each of the four hand-written paragraphs in every /territories guide, in the
 * same order as ca-central-valley-spokes.ts. Written per city because the paragraphs are: a
 * heading has to describe the paragraph under it. Change a paragraph, check its heading.
 */
import { TOWN_SPOKE_HEADINGS } from "./ca-central-valley-towns";
import type { SpokeCopy } from "./types";

const RESPA = "The calculator, and the RESPA line";

export const SPOKE_HEADINGS: Readonly<Record<string, SpokeCopy>> = {
  visalia: {
    "mlo-market-share": ["What the county data counts", "Your share of {total24} loans", "Purchases drove 2024", "Three ZIP codes, {zipPop} residents"],
    "county-loan-limits": ["The {limitYear} limits for {county}", "The borrower who assumes FHA will not reach", "Where the ceiling does apply", "FHA in {county} by the numbers"],
    "realtor-referral-networking": ["How agents choose a lender in Visalia", "Where Cerebro fits", "A calculator agents can use", "Staying inside RESPA"],
    "zip-code-lead-economics": ["The inputs", "The break-even count", "How the loan mix changes the math", "Compared with shared leads"],
  },
  clovis: {
    "mlo-market-share": ["Clovis inside the {county} numbers", "How east Clovis differs", "What share means in an owner-heavy ZIP code", "Equity borrowing after the purchase"],
    "county-loan-limits": ["The {limitYear} limits, and where they bind", "Two groups of Clovis buyers", "The conforming limit covers nearly everything", "Which year's limit applies"],
    "realtor-referral-networking": ["What slows a Clovis escrow", "Answering on Sunday night", "New-home communities", RESPA],
    "zip-code-lead-economics": ["Use the county figure as the cautious input", "The break-even count", "Which ZIP code to hold", "Match the territory to your files"],
  },
  bakersfield: {
    "mlo-market-share": ["The largest market in this series", "Steadier growth than the rest of the Valley", "VA and FHA are a third of the market", "Five ZIP codes, a wide spread"],
    "county-loan-limits": ["The {limitYear} limits for {county}", "Room under the FHA limit", "VA entitlement matters more than the county limit", "Income the limits do not capture"],
    "realtor-referral-networking": ["Pick a side of town", "What agents need on VA and FHA files", "Covering the hours you are not working", RESPA],
    "zip-code-lead-economics": ["Start by choosing the ZIP code", "The break-even count", "If you write VA loans", "A caution about oil-patch income"],
  },
  modesto: {
    "mlo-market-share": ["The county figure is the ceiling", "The home improvement share", "Share that does not come through an agent", "Mostly conventional borrowers with equity"],
    "county-loan-limits": ["A limit that differs between 2026 and 2027", "Look the county up every year", "Room under the FHA limit", "What the FHA loan data says"],
    "realtor-referral-networking": ["Two kinds of Modesto buyer", "Covering nights and weekends", "The homeowners no agent is talking to", RESPA],
    "zip-code-lead-economics": ["The purchase-only math", "What purchase-only math leaves out", "Owners with equity, by ZIP code", "Count only what your company can write"],
  },
  stockton: {
    "mlo-market-share": ["The county figure is the outer bound", "Bigger loans, mostly conventional", "Buyers who shop several cities", "The range inside Stockton"],
    "county-loan-limits": ["The FHA exception: {fhaLimit}", "What changes at the county line", "Room under the FHA limit", "A high limit that goes underused"],
    "realtor-referral-networking": ["Buyers who move between towns", "Bring agents the FHA limit", "Nights and weekends", RESPA],
    "zip-code-lead-economics": ["The inputs", "The break-even count", "The catch: competition for the borrower", "Why the choice of ZIP code matters"],
  },
  merced: {
    "mlo-market-share": ["The smallest market in this series", "Twelve loans against {total24}", "A loan mix that leans FHA and VA", "Three ZIP codes that are not alike"],
    "county-loan-limits": ["The {limitYear} limits for {county}", "Multi-unit and student housing purchases", "The question a local loan officer asks", "For the ordinary purchase"],
    "realtor-referral-networking": ["A small agent community", "Two kinds of agents worth meeting", "Reachable at odd hours", RESPA],
    "zip-code-lead-economics": ["How little it takes to break even", "The other side: volume", "Who a Merced territory suits", "Choosing between the ZIP codes"],
  },
  kingsburg: {
    "mlo-market-share": ["One ZIP code, no loan data of its own", "Share is a short list of names", "Consistency over reach", "Selma, Reedley and Dinuba next door"],
    "county-loan-limits": ["The {limitYear} limits for Kingsburg", "The county line inside ZIP code {topZip}", "Wells, septic and acreage", "USDA: check the address"],
    "realtor-referral-networking": ["The referral network is the town", "The files that test a lender", "Reachable when it counts", RESPA],
    "zip-code-lead-economics": ["One plan, one ZIP code, the whole town", "The break-even count", "Be clear-eyed about volume", "As part of a larger footprint"],
  },
  ...TOWN_SPOKE_HEADINGS,
};
