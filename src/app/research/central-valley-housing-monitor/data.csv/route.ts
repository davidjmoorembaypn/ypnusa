import { monitorCsv } from "@/lib/central-valley-monitor";
import { currentMonitor } from "@/lib/central-valley-monitor-source";

export const revalidate = 300;

export async function GET() {
  return new Response(monitorCsv(currentMonitor()), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="ypn-usa-central-valley-housing-monitor.csv"',
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex",
    },
  });
}
