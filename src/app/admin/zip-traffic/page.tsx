import type { Metadata } from "next";
import Link from "next/link";
import { SessionBar } from "@/components/session-bar";
import { requireAdminSession } from "@/lib/auth";
import { zipPlace } from "@/lib/geo/zip-geo";
import { indexableZips } from "@/lib/zip-index";
import { searchTrafficForZip, searchTrafficIsPublic, zipTrafficSnapshot } from "@/lib/zip-search-traffic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ZIP code pages on Google",
  robots: { index: false, follow: false },
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

/** The owner's own view of the real Google Search numbers, one row per ZIP code page. */
export default async function AdminZipTrafficPage() {
  await requireAdminSession("/admin/zip-traffic");
  const { startDate, endDate, fetchedOn, rows } = zipTrafficSnapshot();
  const zips = [...new Set([...rows.map((row) => row.zip), ...indexableZips()])];
  const list = zips
    .flatMap((zip) => searchTrafficForZip(zip) ?? [])
    .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || a.zip.localeCompare(b.zip));
  const shown = list.filter((item) => item.state === "shown").length;
  const total = (key: "impressions" | "clicks") => list.reduce((sum, item) => sum + item[key], 0).toLocaleString("en-US");

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/admin" className="font-semibold text-cyan-700 hover:text-teal-600">Back to the owner dashboard</Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-2xl font-semibold">ZIP code pages on Google</h1>
          <p className="mt-2 text-sm text-slate-700">
            {day(startDate)} to {day(endDate)}: Google showed {shown} of these {list.length} pages, {total("impressions")} times in total, with {total("clicks")} clicks.
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Real Google Search Console numbers, copied on {day(fetchedOn)}. They change only when a newer copy is added.{" "}
            {searchTrafficIsPublic() ? "Visitors also see them on the ZIP code checker." : "Only you see them: the ZIP code checker shows local market demand instead."}
          </p>
        </header>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">ZIP code</th>
                <th scope="col" className="px-4 py-3">Place</th>
                <th scope="col" className="px-4 py-3 text-right">Times shown</th>
                <th scope="col" className="px-4 py-3 text-right">Clicks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((item) => {
                const place = zipPlace(item.zip);
                return (
                  <tr key={item.zip}>
                    <td className="px-4 py-2"><Link href={`/zip/${item.zip}`} className="font-semibold text-cyan-700">{item.zip}</Link></td>
                    <td className="px-4 py-2 text-slate-700">{place ? `${place.city}, ${place.state}` : ""}</td>
                    {item.state === "shown" ? (
                      <>
                        <td className="px-4 py-2 text-right">{item.impressions.toLocaleString("en-US")}</td>
                        <td className="px-4 py-2 text-right">{item.clicks.toLocaleString("en-US")}</td>
                      </>
                    ) : (
                      <td colSpan={2} className="px-4 py-2 text-right text-slate-500">Not shown yet</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
