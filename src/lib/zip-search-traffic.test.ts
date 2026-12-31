import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { buildSnapshot } from "../../scripts/build-zip-search-traffic.mjs";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-zip-traffic-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.ZIP_SEARCH_TRAFFIC_PUBLIC;

describe("Google Search numbers per ZIP code page", async () => {
  const { publicSearchTrafficForZip, searchTrafficForZip, zipTrafficSnapshot } = await import("./zip-search-traffic");
  const { GET } = await import("../app/api/territory/check/route");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const data = { startDate: "2026-12-01", endDate: "2026-12-28", fetchedOn: "2026-12-31", rows: [{ zip: "93277", impressions: 12, clicks: 2 }] };
  const on = { ZIP_SEARCH_TRAFFIC_PUBLIC: "true" };
  const now = new Date("2026-12-31T18:00:00Z");

  it("the file on disk holds real whole numbers with their dates", () => {
    const { startDate, endDate, fetchedOn, rows } = zipTrafficSnapshot();
    assert.ok(startDate < endDate && endDate <= fetchedOn);
    assert.equal(new Set(rows.map((row) => row.zip)).size, rows.length);
    for (const row of rows) assert.ok(/^\d{5}$/.test(row.zip) && Number.isInteger(row.impressions) && row.clicks <= row.impressions && row.clicks >= 0);
  });

  it("reports what Google reported, and says so plainly when there is nothing", () => {
    const of = (zip: string, open: boolean) => searchTrafficForZip(zip, data, () => open);
    assert.deepEqual(of("93277", true), { zip: "93277", state: "shown", impressions: 12, clicks: 2, startDate: "2026-12-01", endDate: "2026-12-28" });
    assert.deepEqual([of("93291", true)?.state, of("93291", true)?.impressions], ["not_shown", 0]);
    assert.equal(of("93291", false)?.state, "not_open");
    assert.equal(of("00000", true), null);
  });

  it("stays off the public checker unless switched on, and never shows an old copy", () => {
    assert.equal(publicSearchTrafficForZip("93277", { env: {}, now, data }), null);
    assert.equal(publicSearchTrafficForZip("93277", { env: { ZIP_SEARCH_TRAFFIC_PUBLIC: "1" }, now, data }), null);
    assert.equal(publicSearchTrafficForZip("93277", { env: on, now, data })?.impressions, 12);
    assert.equal(publicSearchTrafficForZip("93277", { env: on, now: new Date("2027-03-01T00:00:00Z"), data }), null);
  });

  it("the checker's answer has market demand and no Google numbers by default", async () => {
    const body = await (await GET(new Request("https://ypnus.com/api/territory/check?zip=93291"))).json();
    assert.equal(body.searchTraffic, null);
    assert.equal(body.loanDemand.areaName, "Tulare County, CA");
    const bad = await (await GET(new Request("https://ypnus.com/api/territory/check?zip=12"))).json();
    assert.deepEqual([bad.loanDemand, bad.searchTraffic], [null, null]);
  });

  it("copies a Search Console export without adding or losing anything", () => {
    const page = (url: string, impressions: number, clicks = 0) => ({ keys: [url], impressions, clicks });
    const source = { startDate: "2026-12-01", endDate: "2026-12-28", rows: [page("https://ypnus.com/zip/93277", 3, 1), page("https://ypnus.com/zip/93277?utm_source=x", 2), page("https://ypnus.com/pricing", 90, 4), page("https://other.example/zip/93277", 9)] };
    const build = (changes = {}) => buildSnapshot({ ...source, ...changes }, "2026-12-01", "2026-12-28", "2026-12-31");
    assert.deepEqual(build().rows, [{ zip: "93277", impressions: 5, clicks: 1 }]);
    assert.throws(() => build({ hasMore: true }), /cut short/);
    assert.throws(() => build({ endDate: "2026-12-20" }), /dates/);
    assert.throws(() => build({ rows: [page("https://ypnus.com/zip/93277", 1, 2)] }), /Bad numbers/);
  });
});
