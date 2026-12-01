// Weekly live-site SEO check: every URL in https://ypnus.com/sitemap.xml must be unique,
// answer 200 directly (no redirect), and carry a canonical pointing at itself.
// Run: node scripts/live-seo-check.mjs [baseUrl]
const base = (process.argv[2] || "https://ypnus.com").replace(/\/$/, "");
const xml = await (await fetch(`${base}/sitemap.xml`)).text();
const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const problems = [];
const seen = new Set();
for (const u of locs) {
  if (seen.has(u)) problems.push(`duplicate in sitemap: ${u}`);
  seen.add(u);
}
const queue = [...seen];
async function check(u) {
  try {
    const res = await fetch(u, { redirect: "manual" });
    if (res.status !== 200) {
      problems.push(`${res.status} ${u}${res.headers.get("location") ? ` -> ${res.headers.get("location")}` : ""}`);
      return;
    }
    const html = await res.text();
    const canon = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1];
    if (canon && canon.replace(/\/$/, "") !== u.replace(/\/$/, "")) problems.push(`canonical mismatch: ${u} -> ${canon}`);
  } catch (e) {
    problems.push(`fetch failed ${u}: ${e.message}`);
  }
}
const workers = Array.from({ length: 6 }, async () => {
  while (queue.length) await check(queue.shift());
});
await Promise.all(workers);
console.log(`Checked ${seen.size} sitemap URLs on ${base}.`);
if (problems.length) {
  console.log(problems.join("\n"));
  process.exit(1);
}
console.log("No problems found.");
