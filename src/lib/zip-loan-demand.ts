import { zipMarketTrend, type TrendUnit } from "@/lib/zip-market-trend";

/**
 * Local home loan demand for the ZIP code checker: how many home loans closed around a ZIP code in
 * the newest year on file, from public federal (HMDA) records already in this repo.
 *
 * Federal loan records are not published by ZIP code, so every figure is for the whole county or
 * metro area and names it. This is market demand. It is never YPN USA's own traffic, a lead count
 * or a forecast, and LOAN_DEMAND_NOTE has to show wherever the numbers do. A ZIP code outside the
 * areas on file gets null, never a borrowed or estimated number.
 *
 * Server-only (reads the ZIP code data files).
 */

export const LOAN_DEMAND_SOURCE = "Public federal home loan records (HMDA)";

export interface ZipLoanDemand {
  areaName: string;
  scope: "county" | "metro";
  year: number;
  figures: Array<{ label: string; value: number; unit: TrendUnit }>;
  /** Page with the full figures for the area. */
  reportPath: string | null;
  note: string;
}

/** What the checker shows, in this order. Other rows on file (FHA, VA, denials) stay on the report page. */
const SHOWN = ["Purchase loans", "Refinance loans (cash-out included)", "Average purchase loan"];
const FALLBACK = ["Home loans closed"];

export function loanDemandNote(scope: "county" | "metro"): string {
  const area = scope === "county" ? "county" : "metro area";
  return `Market demand: loans that lenders reported closing across the whole ${area}, not this ZIP code alone. It is not traffic to YPN USA, a lead count or a forecast. Source: ${LOAN_DEMAND_SOURCE}.`;
}

export function loanDemandForZip(zip: string): ZipLoanDemand | null {
  const trend = zipMarketTrend(zip);
  if (!trend || trend.scope === "none" || !trend.areaName) return null;
  for (const labels of [SHOWN, FALLBACK]) {
    // Newest year first; a period without these rows (some metro areas) is passed over.
    for (const period of trend.periods) {
      const figures = labels.flatMap((label) => {
        const row = period.rows.find((item) => item.label === label);
        return row && row.after > 0 ? [{ label, value: row.after, unit: row.unit }] : [];
      });
      if (figures.length) {
        return { areaName: trend.areaName, scope: trend.scope, year: period.toYear, figures, reportPath: trend.reportPath, note: loanDemandNote(trend.scope) };
      }
    }
  }
  return null;
}
