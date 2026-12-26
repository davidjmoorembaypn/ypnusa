import { DataLookup } from "@/components/embed/data-lookup";
import { DENIAL_REPORT_PATH, METRO_DENIAL_ROWS, OUTCOME_PREV_YEAR, OUTCOME_YEAR, formatPoints } from "@/lib/metro-outcomes";
import { MARKETING_SITE_URL } from "@/lib/site";

const pct = (value: number) => `${value.toFixed(1)}%`;

/** Embeddable denial rate lookup. ?metro= takes a metro code from the report and is only used to preselect a listed option. */
export default async function EmbedDenialRatesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { metro } = await searchParams;
  const options = [...METRO_DENIAL_ROWS]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((row) => ({
      id: row.code,
      name: row.name,
      stats: [
        { label: `Home purchase denial rate, ${OUTCOME_YEAR}`, value: pct(row.purchaseRate), note: `${pct(row.purchaseRatePrev)} in ${OUTCOME_PREV_YEAR}` },
        { label: "Change in a year", value: `${formatPoints(row.purchaseChange)} pts`, note: "percentage points" },
        { label: `All home loans, ${OUTCOME_YEAR}`, value: pct(row.allRate), note: "refinances and home equity included" },
        { label: "Rank by denial rate", value: `${row.rank} of ${METRO_DENIAL_ROWS.length}`, note: "1 is the highest rate" },
      ],
    }));
  return (
    <main aria-label="Mortgage denial rate lookup">
      <DataLookup
        widget="denial-rates"
        heading="Mortgage denial rates by metro area"
        pickLabel="Metro area"
        options={options}
        initialId={typeof metro === "string" ? metro : undefined}
        source="YPN USA analysis of public HMDA data. Past applications only, not a prediction or a commitment to lend."
        reportUrl={`${MARKETING_SITE_URL}${DENIAL_REPORT_PATH}`}
        reportLabel="Full table and method"
      />
    </main>
  );
}
