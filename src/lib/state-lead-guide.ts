/**
 * Two additions to the state hubs (/markets/<state>), Dec 26 2026:
 *   1. a 2025 table for every state: loans made in each metro, the change from 2024, and how often
 *      lenders turned down a home purchase application;
 *   2. a written "mortgage leads in <state>" section with a visible FAQ, for states where loan
 *      officers search for one. Florida is the first.
 * Every figure is worked out from the public HMDA file (src/lib/metro-outcomes.ts), so the text and
 * the table can't disagree. Add a state only with advice that is true for that state.
 */
import { METRO_AREA_YEAR, statsFor, type MetroArea } from "@/content/metro-areas";
import { formatCount } from "@/content/market-report";
import { METRO_DENIAL_ROWS, OUTCOME_PREV_YEAR, OUTCOME_YEAR, type MetroDenialRow } from "@/lib/metro-outcomes";
import type { StateMarket } from "@/lib/state-markets";

export interface StateLeadGuide {
  heading: string;
  /** The short answer, quotable on its own. */
  answer: string;
  steps: readonly { title: string; text: string; href: string; linkLabel: string }[];
  faq: readonly { q: string; a: string }[];
}

/** 2025 results for the state's metros, most loans first. */
export function stateOutcomeRows(state: StateMarket): MetroDenialRow[] {
  return state.metros
    .flatMap((m) => METRO_DENIAL_ROWS.find((row) => row.code === m.code) ?? [])
    .sort((a, b) => b.originations - a.originations);
}

/** "+1.9%" / "-0.4%" */
export function changeLabel(now: number, before: number): string {
  const change = Math.round((now / before - 1) * 1000) / 10;
  return `${change > 0 ? "+" : ""}${change.toFixed(1)}%`;
}

/** "up 1.9%" / "down 0.4%", for use inside a sentence. */
const inWords = (now: number, before: number) => `${now >= before ? "up" : "down"} ${changeLabel(now, before).replace(/^[+-]/, "")}`;

function floridaGuide(state: StateMarket): StateLeadGuide {
  const rows = stateOutcomeRows(state);
  const total = rows.reduce((sum, r) => sum + r.originations, 0);
  const before = rows.reduce((sum, r) => sum + r.originationsPrev, 0);
  const [first, second] = rows;
  const [high, next] = [...rows].sort((a, b) => a.rank - b.rank);
  const by = (value: (m: MetroArea) => number) => [...state.metros].sort((a, b) => value(b) - value(a));
  const [fha] = by((m) => statsFor(m).fhaShare);
  const [va, va2] = by((m) => statsFor(m).vaShare);
  const purchase = by((m) => statsFor(m).purchaseShare);
  const least = purchase[purchase.length - 1];
  const southFlorida = rows.filter((r) => ["Miami", "Fort Lauderdale", "West Palm Beach"].includes(r.short)).reduce((sum, r) => sum + r.originations, 0);
  const growing = [...rows].sort((a, b) => b.originations / b.originationsPrev - a.originations / a.originationsPrev)[0];
  return {
    heading: "How to get mortgage leads in Florida",
    answer: `Lenders made ${formatCount(total)} home loans in ${rows.length} Florida metros in ${OUTCOME_YEAR}, ${inWords(total, before)} from ${OUTCOME_PREV_YEAR}. The surest way to win some of them is to pick one metro and one loan type, be easy to find there, and answer every borrower within minutes. Statewide lead lists spread you across markets that behave very differently.`,
    steps: [
      {
        title: "Pick a metro by volume, then by loan type",
        text: `${first.short} (${formatCount(first.originations)} loans) and ${second.short} (${formatCount(second.originations)}) were the busiest in ${OUTCOME_YEAR}. ${growing.short} grew the fastest, ${inWords(growing.originations, growing.originationsPrev)} from ${OUTCOME_PREV_YEAR}. FHA loans were ${statsFor(fha).fhaShare}% of ${METRO_AREA_YEAR} loans in ${fha.short}. VA loans were ${statsFor(va).vaShare}% in ${va.short} and ${statsFor(va2).vaShare}% in ${va2.short}.`,
        href: "/blog/mortgage-lead-sources-by-loan-type",
        linkLabel: "Lead sources by loan type",
      },
      {
        title: "Offer a second look where more buyers hear no",
        text: `${high.short} had the highest home purchase denial rate of the 100 busiest US metros in ${OUTCOME_YEAR}, at ${high.purchaseRate}%. ${next.short} was at ${next.purchaseRate}%. If you place self-employed, investor or low down payment files well, say so on your page. Promise a careful review, never an approval.`,
        href: "/research/mortgage-denial-rates",
        linkLabel: "Denial rates for 100 metros",
      },
      {
        title: "Match your message to why people borrow there",
        text: `Home purchases were ${statsFor(purchase[0]).purchaseShare}% of ${METRO_AREA_YEAR} loans in ${purchase[0].short} but ${statsFor(least).purchaseShare}% in ${least.short}, where more owners refinance or take cash out. Lead with first homes in the first and home equity in the second.`,
        href: "/loan-types/heloc-leads",
        linkLabel: "Home equity leads",
      },
      {
        title: "Decide what to buy and what to build",
        text: "Shared leads bring names this week and stop when you stop paying. A Google Business Profile, local pages and referral partners take months and stay yours. Compare them by cost per closed loan before you spend.",
        href: "/blog/mortgage-lead-channels-ranked-for-2026",
        linkLabel: "Loan officer leads, ranked",
      },
    ],
    faq: [
      {
        q: "Which Florida metro has the most mortgage borrowers?",
        a: `${first.short}. Lenders made ${formatCount(first.originations)} home loans there in ${OUTCOME_YEAR}, just ahead of ${second.short} with ${formatCount(second.originations)}, according to federal HMDA data. That data counts Miami, Fort Lauderdale and West Palm Beach separately; together they had ${formatCount(southFlorida)}.`,
      },
      {
        q: "Can I buy exclusive mortgage leads in Florida?",
        a: "Yes, some sellers offer them, but exclusive only means what the contract says. Get in writing how many lenders receive each borrower and whether the lead is resold later. On YPN USA, one loan officer holds each Florida ZIP code, and that is exclusive within YPN USA only.",
      },
      {
        q: "Do I need a Florida license to work Florida leads?",
        a: "Generally yes. State-licensed loan officers need a license in the state where the home is, and loan officers at banks register through NMLS instead. Check with your compliance team before you market in a new state.",
      },
      {
        q: "Where are home loans denied most often in Florida?",
        a: `${high.short}, where lenders denied ${high.purchaseRate}% of the home purchase applications they decided in ${OUTCOME_YEAR}. ${next.short} was next at ${next.purchaseRate}%. Withdrawn and incomplete files aren't counted.`,
      },
    ],
  };
}

const GUIDES: Readonly<Record<string, (state: StateMarket) => StateLeadGuide>> = { FL: floridaGuide };

export function stateLeadGuide(state: StateMarket): StateLeadGuide | undefined {
  return GUIDES[state.code]?.(state);
}
