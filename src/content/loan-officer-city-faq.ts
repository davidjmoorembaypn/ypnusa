/**
 * FAQ for one /loan-officers/<city> page. The hub (/loan-officers) keeps the general FAQ in
 * marketFaq(); a city page answers questions only that place can answer, built from the same
 * Census and HMDA figures its "by the numbers" section shows. Nothing here is typed by hand:
 * every number is read from the market data so the tests can check it.
 *
 * Kept verbatim from marketFaq(): the ZIP code exclusivity sentences and the "not a lender"
 * answer (owner-approved compliance wording). Do not reword them here.
 */
import { cityMarketFacts } from "@/content/california-city-markets";
import { marketFaq, type MloMarket } from "@/content/mlo-markets";
import { HOT_MARKET_POOL, HOT_MARKET_PREV_YEAR, HOT_MARKET_SOURCE, HOT_MARKET_YEAR } from "@/content/hot-markets";
import { formatCount, formatDollars } from "@/content/market-report";
import { MARKET_LABEL } from "@/lib/zip-market";

export interface FaqItem {
  q: string;
  a: string;
}

/** Owner-approved exclusivity wording, the same sentences marketFaq() uses on the hub. */
const ZIP_EXCLUSIVITY =
  "Each ZIP code can be held by one YPN USA loan officer at a time. Exclusivity applies within YPN USA. Checking a ZIP code is free and does not reserve it; it locks at your first payment.";

/** ZIP codes named in one answer before "and N more". */
const ZIPS_SHOWN = 6;

const signedPct = (v: number) => `${v > 0 ? "+" : ""}${v}%`;
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};

function zipAnswer(market: MloMarket): FaqItem {
  const local = cityMarketFacts(market);
  const named = local
    ? local.zipRows.map((r) => `${r.zip} (${formatCount(r.population)} people)`)
    : market.zipCodes;
  const shown = named.slice(0, ZIPS_SHOWN);
  const more = named.length - shown.length;
  const names = list(more > 0 ? [...shown, `${more} more`] : shown);
  // Census rows are every ZIP code where people live; a hand-picked list is only the ones this page covers.
  const lead = local
    ? named.length === 1
      ? `${market.city} has one ZIP code where people live: ${shown[0]}.`
      : `${market.city} has ${named.length} ZIP codes where people live: ${names}.`
    : named.length === 1
      ? `This page covers one ${market.city} ZIP code: ${shown[0]}.`
      : `This page covers ${named.length} ${market.city} ZIP codes: ${names}.`;
  return { q: `Which ZIP codes can I claim in ${market.city}?`, a: `${lead} ${ZIP_EXCLUSIVITY}` };
}

function localAnswers(market: MloMarket): FaqItem[] {
  const local = cityMarketFacts(market);
  if (!local) return [];
  const main = local.zipRows[0];
  const items: FaqItem[] = [
    {
      q: `What did ${local.countyName} lenders close in ${local.year}?`,
      a: `${formatCount(local.countyLoans)} home loans, against ${formatCount(local.countyLoansPrev)} in ${local.previousYear} (${signedPct(local.countyChangePct)}). Home purchases were ${local.purchaseSharePct}% of them, averaging ${formatDollars(local.avgPurchaseLoan)}; FHA loans were ${local.fhaPct}% and VA loans ${local.vaPct}%. These figures cover all of ${local.countyName}, not ${market.city} alone, and count closed loans, not leads. Source: CFPB / FFIEC HMDA data.`,
    },
  ];
  if (main && main.homeValue !== null && main.ownerSharePct !== null && main.income !== null) {
    const place = local.town ? "towns" : "cities";
    items.push({
      q: `How does ${market.city} compare with the other ${place} on this list?`,
      a: `Going by each place's most populous ZIP code, ${market.city}'s median home value of ${formatDollars(main.homeValue)} is the ${ordinal(local.homeValueRank)} highest of the ${local.cityCount} ${place} YPN USA covers on this list. In ZIP code ${main.zip}, ${main.ownerSharePct}% of households own their home and the median household income is ${formatDollars(main.income)}. ${MARKET_LABEL}`,
    });
  }
  return items;
}

function hotAnswers(market: MloMarket): FaqItem[] {
  const hot = market.hot;
  if (!hot) return [];
  return [
    {
      q: `How fast are home loans growing in the ${hot.metroName} metro area?`,
      a: `Purchase and refinance loans closed in the ${hot.metroName} metro area went from ${formatCount(hot.loansPrev)} in ${HOT_MARKET_PREV_YEAR} to ${formatCount(hot.loansNow)} in ${HOT_MARKET_YEAR} (${signedPct(hot.growth)}). Purchase loans changed ${signedPct(hot.purchaseGrowth)} and refinance loans, cash-out included, ${signedPct(hot.refiGrowth)}. That ranks ${ordinal(hot.rank)} of ${HOT_MARKET_POOL} large metro areas. These are past loan counts, not leads or a forecast. Source: ${HOT_MARKET_SOURCE}.`,
    },
  ];
}

function nearbyAnswer(market: MloMarket): FaqItem[] {
  if (market.nearby.length === 0) return [];
  return [
    {
      q: `Which communities near ${market.city} can I check?`,
      a: `Nearby places named for this market: ${list(market.nearby)}. You can check their ZIP codes the same way, free.`,
    },
  ];
}

/** The FAQ shown, and sent as FAQPage JSON-LD, on one city page. */
export function cityPageFaq(market: MloMarket): FaqItem[] {
  const data = [...localAnswers(market), ...hotAnswers(market)];
  const notALender = marketFaq(market).find((item) => item.q.startsWith("Is YPN USA a lender"));
  return [zipAnswer(market), ...(data.length > 0 ? data : nearbyAnswer(market)), ...(notALender ? [notALender] : [])];
}
