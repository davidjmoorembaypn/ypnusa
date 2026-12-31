import { PROPERTY_TAX_CONTEXT } from "@/content/zip-flagship";
import { zipPlace } from "@/lib/geo/zip-geo";
import { DEFAULT_TAX_RATE_PCT } from "@/lib/home-calc";
import { countiesForZip, countyLimit, LOAN_LIMIT_YEARS } from "@/lib/loan-limits";
import { currentMarketRates, type MarketRates } from "@/lib/market-rates";
import { publicOfficerPageForZip } from "@/lib/officer-profile";
import { paidLedgerClaimedZips } from "@/lib/territory";
import { zipMarket, zipPropertyTax } from "@/lib/zip-market";

/**
 * The numbers behind the payment estimate on a ZIP code page: the Census median home value, a local
 * property tax rate, Freddie Mac's weekly national average and the county's conforming loan limit.
 * Null when any number that matters is missing or too old, and then the page shows no estimate.
 */
export interface ZipPaymentScenario {
  zip: string;
  place: string;
  homePrice: number;
  taxRatePct: number;
  taxNote: string;
  rates: MarketRates;
  /** The average only covers loans up to this amount. Null when the county is not known. */
  conformingLimit: { year: number; amount: number } | null;
}

function propertyTax(zip: string, state: string): Pick<ZipPaymentScenario, "taxRatePct" | "taxNote"> {
  // Prop 13 keeps long-time owners' bills low, so what current owners pay would mislead a California buyer.
  if (state === "CA") {
    const taxRatePct = PROPERTY_TAX_CONTEXT.typicalLowPct;
    return { taxRatePct, taxNote: `Property tax uses ${taxRatePct}% of the price a year, a common total for a newly bought California home.` };
  }
  const paid = zipPropertyTax(zip);
  if (paid && !paid.atLeast) {
    return { taxRatePct: paid.pct, taxNote: `Property tax uses ${paid.pct}% of the price a year, what owners in ${zip} typically paid (Census). A new buyer's bill can be higher.` };
  }
  const taxRatePct = Math.max(DEFAULT_TAX_RATE_PCT, paid?.pct ?? 0);
  return { taxRatePct, taxNote: `Property tax uses an example of ${taxRatePct}% of the price a year.${paid ? " Owners here often pay more." : ""}` };
}

/**
 * The estimate for a public ZIP code page. A page a loan officer holds is that officer's own
 * marketing, and an ad that names a rate or a payment has to give an APR (Regulation Z, 12 CFR
 * 1026.24). So it stays off there until the officer turns it on, after asking their company.
 */
export function publicZipPaymentScenario(zip: string): ZipPaymentScenario | null {
  if (paidLedgerClaimedZips().has(zip) && !publicOfficerPageForZip(zip)?.settings?.paymentEstimate) return null;
  return zipPaymentScenario(zip);
}

export function zipPaymentScenario(zip: string, now: Date = new Date(), rates: MarketRates | null = currentMarketRates(now)): ZipPaymentScenario | null {
  const place = zipPlace(zip);
  const market = zipMarket(zip);
  if (!rates || !place?.city || !market?.medianHomeValue || market.homeValueTopCoded) return null;

  const { taxRatePct, taxNote } = propertyTax(zip, place.state);
  const year = LOAN_LIMIT_YEARS.find((y) => y === now.getUTCFullYear()) ?? LOAN_LIMIT_YEARS[LOAN_LIMIT_YEARS.length - 1];
  const county = countiesForZip(zip)?.[0]?.county ?? null;
  return {
    zip,
    place: `${place.city} ${zip}`,
    homePrice: market.medianHomeValue,
    taxRatePct,
    taxNote,
    rates,
    conformingLimit: county ? { year, amount: countyLimit(county, year, 1) } : null,
  };
}
