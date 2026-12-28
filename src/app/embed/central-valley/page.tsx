import { DataLookup } from "@/components/embed/data-lookup";
import { MONITOR_PATH, formatRateChange, monitorView, monthShort, yearBefore } from "@/lib/central-valley-monitor";
import { currentMonitor } from "@/lib/central-valley-monitor-source";
import { MARKETING_SITE_URL } from "@/lib/site";

const n = (value: number) => value.toLocaleString("en-US");

/** Embeddable county lookup. ?county= takes a five-digit county code and is only used to preselect a listed option. */
export default async function EmbedCentralValleyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { county } = await searchParams;
  const view = monitorView(currentMonitor());
  const year = view.permitMonth.slice(0, 4);
  const options = [...view.rows]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((row) => ({
      id: row.fips,
      name: `${row.name}, CA`,
      stats: [
        { label: `New homes authorized, ${monthShort(view.permitMonth)}`, value: n(row.homes), note: `${n(row.homesYearAgo)} in ${monthShort(yearBefore(view.permitMonth))}` },
        { label: `So far in ${year}`, value: n(row.ytd), note: `${n(row.ytdPrev)} in the same months of ${Number(year) - 1}` },
        { label: `Unemployment, ${monthShort(view.rateMonth)}`, value: `${row.rate.toFixed(1)}%`, note: "not seasonally adjusted" },
        {
          label: "Unemployment, change in a year",
          value: `${formatRateChange(row.rateCompare, row.rateYearAgo)} pts`,
          note: `${monthShort(yearBefore(view.rateCompareMonth))} to ${monthShort(view.rateCompareMonth)}`,
        },
      ],
    }));
  return (
    <main aria-label="Central Valley housing monitor">
      <DataLookup
        widget="central-valley"
        heading="Central Valley housing monitor"
        pickLabel="County"
        options={options}
        initialId={typeof county === "string" ? county : undefined}
        source="U.S. Census Bureau building permits and Bureau of Labor Statistics data, summarized by YPN USA."
        reportUrl={`${MARKETING_SITE_URL}${MONITOR_PATH}`}
        reportLabel="All eight counties and method"
      />
    </main>
  );
}
