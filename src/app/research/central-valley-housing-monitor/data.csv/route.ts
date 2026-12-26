import { loadMonitor, monitorCsv } from "@/lib/central-valley-monitor";

export const revalidate = 86400;

export async function GET() {
  return new Response(monitorCsv(await loadMonitor()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ypn-usa-central-valley-housing-monitor.csv"',
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
