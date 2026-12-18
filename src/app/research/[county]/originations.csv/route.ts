import { countyLoanPurposeTrend, getReportCounty } from "@/content/market-report";

export async function GET(_request: Request, { params }: { params: Promise<{ county: string }> }) {
  const { county: slug } = await params;
  const county = getReportCounty(slug);
  if (!county) return new Response("County not found", { status: 404 });

  const lines = countyLoanPurposeTrend(county).map(({ year, purchase, refinance }) =>
    [county.fips, year, purchase, refinance].join(","),
  );
  return new Response(["county_fips,year,purchase_originations,refinance_originations_including_cash_out", ...lines, ""].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${county.slug}-originations.csv"`,
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
