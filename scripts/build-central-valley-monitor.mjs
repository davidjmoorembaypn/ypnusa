#!/usr/bin/env node
/**
 * Builds the data behind /research/central-valley-housing-monitor and the 2025 numbers on the
 * county report pages. Three public U.S. government sources, no key and no cost:
 *
 *  - Census Bureau, Building Permits Survey, monthly county files (new homes authorized)
 *    https://www2.census.gov/econ/bps/County/co<YYMM>c.txt
 *  - Bureau of Labor Statistics, Local Area Unemployment Statistics (not seasonally adjusted)
 *    https://api.bls.gov/publicAPI/v1/timeseries/data/
 *  - CFPB / FFIEC HMDA Data Browser (originated home loans, one calendar year), only with --hmda
 *
 *   node scripts/build-central-valley-monitor.mjs [output.json] [--hmda]
 *
 * Refuses to write a file with a hole in it: every county must have every month.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const OUT = args.find((a) => !a.startsWith("--")) ?? "src/content/central-valley-monitor.generated.json";
const WITH_HMDA = args.includes("--hmda");
const HMDA_YEAR = 2025;
const MONTHS = 25;
const COUNTIES = { "06019": "Fresno", "06029": "Kern", "06031": "Kings", "06039": "Madera", "06047": "Merced", "06077": "San Joaquin", "06099": "Stanislaus", "06107": "Tulare" };
const FIPS = Object.keys(COUNTIES);
const UA = { "user-agent": "Mozilla/5.0 (compatible; data-build)" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchRetry(url, init = {}, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { ...init, headers: { ...UA, ...init.headers }, signal: AbortSignal.timeout(60_000) });
      if (res.ok || res.status === 404) return res;
      if (i >= tries) throw new Error(`${url} -> ${res.status}`);
    } catch (error) {
      if (i >= tries) throw error;
    }
    await sleep(2_000 * i);
  }
}

const monthKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const back = (n) => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1)); };

async function permitsFor(month) {
  const res = await fetchRetry(`https://www2.census.gov/econ/bps/County/co${month.slice(2, 4)}${month.slice(5)}c.txt`);
  if (res.status === 404) return null;
  const rows = {};
  for (const line of (await res.text()).split(/\r?\n/)) {
    const c = line.split(",").map((x) => x.trim());
    const fips = `${c[1]}${c[2]}`;
    if (!COUNTIES[fips] || c[0].replace(/\D/g, "") !== month.replace("-", "")) continue;
    if (!c[5].startsWith(COUNTIES[fips])) throw new Error(`Unexpected name for ${fips}: ${c[5]}`);
    // Bldgs, units, value for 1 unit, 2 units, 3-4 units and 5+ units.
    const units = [7, 10, 13, 16].map((i) => Number(c[i]));
    if (units.some((n) => !Number.isInteger(n) || n < 0)) throw new Error(`Bad permit row: ${line}`);
    rows[fips] = [units[0], units[1] + units[2] + units[3]];
  }
  const missing = FIPS.filter((f) => !rows[f]);
  if (missing.length) throw new Error(`Permits ${month}: no row for ${missing.join(", ")}`);
  return rows;
}

async function permits() {
  const byMonth = {};
  for (let n = 1; n < MONTHS + 6 && Object.keys(byMonth).length < MONTHS; n++) {
    const month = monthKey(back(n));
    const rows = await permitsFor(month);
    if (rows) byMonth[month] = rows;
    else if (Object.keys(byMonth).length) throw new Error(`Permits: hole at ${month}`);
  }
  if (Object.keys(byMonth).length < MONTHS) throw new Error("Permits: not enough months");
  return Object.fromEntries(Object.entries(byMonth).sort());
}

async function unemployment() {
  const series = Object.fromEntries(FIPS.map((f) => [`LAUCN${f}0000000003`, f]));
  const year = new Date().getUTCFullYear();
  const res = await fetchRetry("https://api.bls.gov/publicAPI/v1/timeseries/data/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ seriesid: Object.keys(series), startyear: String(year - 2), endyear: String(year) }),
  });
  const body = await res.json();
  if (body.status !== "REQUEST_SUCCEEDED") throw new Error(`BLS: ${JSON.stringify(body.message)}`);
  const byMonth = {};
  for (const s of body.Results.series) {
    for (const p of s.data) {
      if (!/^M(0[1-9]|1[0-2])$/.test(p.period) || !Number.isFinite(Number(p.value))) continue;
      (byMonth[`${p.year}-${p.period.slice(1)}`] ??= {})[series[s.seriesID]] = Number(p.value);
    }
  }
  // A month BLS never published (October 2025) or has not finished is left out for every county.
  const full = Object.entries(byMonth).filter(([, v]) => FIPS.every((f) => v[f] > 0)).sort().slice(-MONTHS);
  if (full.length < 13) throw new Error(`BLS: only ${full.length} full months`);
  return Object.fromEntries(full);
}

async function hmdaCounty(fips) {
  const query = async (extra) => {
    const url = `https://ffiec.cfpb.gov/v2/data-browser-api/view/aggregations?counties=${fips}&years=${HMDA_YEAR}&actions_taken=1${extra}`;
    const { aggregations } = await (await fetchRetry(url)).json();
    if (!Array.isArray(aggregations) || !aggregations.length) throw new Error(`HMDA ${fips}${extra}: empty`);
    return aggregations;
  };
  const pick = (rows, key, code) => { const r = rows.find((x) => String(x[key]) === code); return r ? [r.count, r.sum] : [0, 0]; };
  const [total] = await query("");
  const types = await query("&loan_types=1,2,3,4");
  const purposes = await query("&loan_purposes=1,2,31,32,4");
  const loanTypes = { conventional: pick(types, "loan_types", "1"), fha: pick(types, "loan_types", "2"), va: pick(types, "loan_types", "3"), usda: pick(types, "loan_types", "4") };
  const sum = Object.values(loanTypes).reduce((n, [c]) => n + c, 0);
  if (sum !== total.count) throw new Error(`HMDA ${fips}: loan types add up to ${sum}, not ${total.count}`);
  return {
    total: [total.count, total.sum],
    loanTypes,
    purposes: {
      purchase: pick(purposes, "loan_purposes", "1"),
      homeImprovement: pick(purposes, "loan_purposes", "2"),
      refinance: pick(purposes, "loan_purposes", "31"),
      cashOutRefinance: pick(purposes, "loan_purposes", "32"),
      other: pick(purposes, "loan_purposes", "4"),
    },
  };
}

const out = { fetchedOn: new Date().toISOString().slice(0, 10), permits: await permits(), unemployment: await unemployment() };
if (WITH_HMDA) {
  const counties = {};
  for (const fips of FIPS) counties[fips] = await hmdaCounty(fips);
  writeFileSync("ops/link-engine/hmda-counties-2025.json", `${JSON.stringify({ year: HMDA_YEAR, fetchedOn: out.fetchedOn, counties }, null, 1)}\n`);
}
const sameData = (a, b) => JSON.stringify([a.permits, a.unemployment]) === JSON.stringify([b.permits, b.unemployment]);
if (existsSync(OUT) && sameData(JSON.parse(readFileSync(OUT, "utf8")), out)) console.log("No new data.");
else writeFileSync(OUT, `${JSON.stringify(out)}\n`);
const p = Object.keys(out.permits);
const u = Object.keys(out.unemployment);
console.log(`Permits ${p[0]} to ${p.at(-1)}; unemployment ${u[0]} to ${u.at(-1)} (${u.length} months).`);
