// Builds src/content/metro-outcomes.generated.json: how home loan applications ended in the 100
// metro areas on /markets/metro, for the two newest HMDA years.
//
//   node scripts/build-metro-outcomes.mjs
//
// Source: CFPB / FFIEC HMDA Data Browser aggregations API, one query per metro and year:
// actions_taken=1..5 (originated, approved not accepted, denied, withdrawn, closed incomplete) by
// loan_purposes=1,2,31,32,4,5. Runs in GitHub Actions (.github/workflows/metro-outcomes.yml).
// Every metro must answer for both years, and 2024 must match the counts already in
// src/content/metro-areas-data.ts, or nothing is written.
import { readFileSync, writeFileSync } from "node:fs";

const YEARS = [2025, 2024];
const API = "https://ffiec.cfpb.gov/v2/data-browser-api/view/aggregations";
const OUT = "src/content/metro-outcomes.generated.json";

const source = readFileSync("src/content/metro-areas-data.ts", "utf8");
const codes = [...source.matchAll(/\{ code: "(\d{5})"/g)].map((m) => m[1]);
if (codes.length !== 100) throw new Error(`Expected 100 metro codes, found ${codes.length}`);

async function query(code, year) {
  const url = `${API}?msamds=${code}&years=${year}&actions_taken=1,2,3,4,5&loan_purposes=1,2,31,32,4,5`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": "ypnusa-data-build" }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { aggregations } = await res.json();
      if (!aggregations?.length) throw new Error("no rows");
      const all = [0, 0, 0, 0, 0];
      const purchase = [0, 0, 0, 0, 0];
      for (const row of aggregations) {
        const i = Number(row.actions_taken) - 1;
        all[i] += row.count;
        if (row.loan_purposes === "1") purchase[i] += row.count;
      }
      return { all, purchase };
    } catch (error) {
      if (attempt === 4) throw new Error(`${code} ${year}: ${error.message}`);
      await new Promise((r) => setTimeout(r, 5_000 * attempt));
    }
  }
}

const metros = {};
for (const code of codes) {
  metros[code] = {};
  for (const year of YEARS) {
    metros[code][year] = await query(code, year);
    await new Promise((r) => setTimeout(r, 250));
  }
  const known = new RegExp(`"${code}": \\{\\s*y2024: \\{\\s*actions: \\{ originated: cs\\((\\d+),`).exec(source)?.[1];
  if (Number(known) !== metros[code][2024].all[0]) {
    throw new Error(`${code}: 2024 originations are ${metros[code][2024].all[0]}, the site has ${known}`);
  }
}

const body = { years: YEARS, fetchedOn: new Date().toISOString().slice(0, 10), metros };
// One metro per line keeps the diff readable.
const lines = codes.map((code) => `    "${code}": ${JSON.stringify(metros[code])}`);
writeFileSync(OUT, `{\n  "years": ${JSON.stringify(body.years)},\n  "fetchedOn": "${body.fetchedOn}",\n  "metros": {\n${lines.join(",\n")}\n  }\n}\n`);
console.log(`Wrote ${codes.length} metros, ${YEARS.join(" and ")}.`);
