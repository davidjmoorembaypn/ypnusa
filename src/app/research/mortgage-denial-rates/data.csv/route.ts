import { denialReportCsv } from "@/lib/metro-outcomes";

export const dynamic = "force-static";

export function GET() {
  return new Response(denialReportCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ypn-usa-mortgage-denial-rates-2025.csv"',
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
