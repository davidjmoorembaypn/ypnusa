// Builds src/content/zip-search-traffic.json: Google Search impressions and clicks for each
// ypnus.com/zip/<ZIP code> page.
//
//   node scripts/build-zip-search-traffic.mjs <pages.json> <start YYYY-MM-DD> <end YYYY-MM-DD>
//
// <pages.json> is a Search Console performance export with the "page" dimension, for exactly those
// dates: { "rows": [{ "keys": ["https://ypnus.com/zip/93277"], "clicks": 0, "impressions": 1 }] }.
// Only what Search Console reported is written. A page with no row gets no row here either.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const OUT = "src/content/zip-search-traffic.json";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function buildSnapshot(source, startDate, endDate, fetchedOn) {
  if (!DATE.test(startDate) || !DATE.test(endDate) || startDate > endDate) throw new Error("Give the start and end dates of the export.");
  if (!Array.isArray(source?.rows)) throw new Error("The export has no rows list.");
  if (source.hasMore) throw new Error("The export is cut short: fetch every row first.");
  if ((source.startDate && source.startDate !== startDate) || (source.endDate && source.endDate !== endDate)) throw new Error("The dates don't match the export.");
  const byZip = new Map();
  for (const { keys, clicks, impressions } of source.rows) {
    // The same page can be listed with a query string, a slash or on www.
    const zip = /^https?:\/\/(?:www\.)?ypnus\.com\/zip\/(\d{5})\/?(?:[?#].*)?$/.exec(keys?.[0] ?? "")?.[1];
    if (!zip) continue;
    if (!Number.isInteger(clicks) || !Number.isInteger(impressions) || clicks < 0 || impressions < clicks) throw new Error(`Bad numbers for ${zip}.`);
    const sum = byZip.get(zip) ?? { zip, impressions: 0, clicks: 0 };
    byZip.set(zip, { zip, impressions: sum.impressions + impressions, clicks: sum.clicks + clicks });
  }
  return { startDate, endDate, fetchedOn, rows: [...byZip.values()].sort((a, b) => b.impressions - a.impressions || a.zip.localeCompare(b.zip)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, start, end] = process.argv.slice(2);
  const { rows, ...dates } = buildSnapshot(JSON.parse(readFileSync(file, "utf8")), start, end, new Date().toISOString().slice(0, 10));
  const head = Object.entries(dates).map(([key, value]) => `  "${key}": "${value}",\n`).join("");
  const body = rows.map((row) => `    { "zip": "${row.zip}", "impressions": ${row.impressions}, "clicks": ${row.clicks} }`).join(",\n");
  writeFileSync(OUT, `{\n${head}  "rows": [${body ? `\n${body}\n  ` : ""}]\n}\n`);
  console.log(`${rows.length} ZIP code pages, ${start} to ${end}`);
}
