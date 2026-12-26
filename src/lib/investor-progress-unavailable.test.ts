import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

// Its own file: the store is opened once per process, and here it must be unreadable from the start.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-investor-progress-down-"));
fs.mkdirSync(path.join(dataDir, "store.json")); // A folder where the data file should be: it can't be read.
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.DATABASE_URL;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

test("with no readable data the tracker says so instead of showing numbers", async () => {
  const { GET } = await import("@/app/api/investors/progress/route");
  const { getInvestorProgress } = await import("./investor-progress");
  assert.equal(getInvestorProgress(), null);
  const response = await GET(new Request("https://ypnus.com/api/investors/progress"));
  assert.equal(response.status, 503);
  const text = await response.text();
  assert.match(text, /Tracker updating - check back shortly/);
  assert.doesNotMatch(text, /payingSubscribers|monthlyRevenue/);
});
