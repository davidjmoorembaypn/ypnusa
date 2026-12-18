/**
 * Two payments for the same ZIP code at the same moment: only one may hold it.
 *
 * This file covers the DATA-FILE store (data/store.json), which is what the app uses when
 * YPN_SUBSCRIPTION_STORE is not set to PostgreSQL. The PostgreSQL store has its own race test
 * (postgres-concurrency.test.ts), which needs a real server and runs in CI.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import type { RevenueSubscriptionRecord } from "../types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-json-zip-race-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

const worker = path.join(__dirname, "zip-race-worker.ts");

function pay(zip: string, who: string, startAt: number): Promise<{ who: string; zipClaimed: boolean; zipConflict: boolean }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", worker, zip, who, String(startAt)], {
      env: { ...process.env, LOANPILOT_DATA_DIR: dataDir },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err += chunk));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`worker ${who} exited ${code}: ${err.slice(0, 500)}`))));
  });
}

const holdersOnDisk = (zip: string) =>
  (JSON.parse(fs.readFileSync(path.join(dataDir, "store.json"), "utf8")) as { revenueSubscriptions: RevenueSubscriptionRecord[] }).revenueSubscriptions.filter(
    (record) => record.status === "active" && record.claimedZips.includes(zip),
  );

describe("data-file store: payments for one ZIP code at once", () => {
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("in one process, exactly one of many simultaneous payments locks the ZIP code", async () => {
    const { JsonSubscriptionRepository } = await import("./json-repositories");
    const { subscription } = await import("./test-support");
    const subscriptions = new JsonSubscriptionRepository();
    for (let round = 0; round < 10; round += 1) {
      const zip = String(93200 + round);
      const outcomes = await Promise.all(Array.from({ length: 6 }, () => subscriptions.saveWithZipClaim(subscription(), zip)));
      assert.equal(outcomes.filter((outcome) => outcome.zipClaimed).length, 1, zip);
      assert.equal(outcomes.filter((outcome) => outcome.zipConflict).length, 5, zip);
      assert.equal((await subscriptions.list()).filter((record) => record.claimedZips.includes(zip)).length, 1, zip);
    }
  });

  it("across separate processes sharing the data file, exactly one payment locks the ZIP code", { timeout: 120_000 }, async () => {
    for (const zip of ["93618", "93654"]) {
      // Every worker starts its claim at the same instant, after all of them have loaded.
      const startAt = Date.now() + 6_000;
      const outcomes = await Promise.all(["a", "b", "c", "d"].map((who) => pay(zip, `${zip}_${who}`, startAt)));
      assert.equal(outcomes.filter((outcome) => outcome.zipClaimed).length, 1, `${zip}: ${JSON.stringify(outcomes)}`);
      assert.equal(outcomes.filter((outcome) => outcome.zipConflict).length, 3, zip);
      const holders = holdersOnDisk(zip);
      assert.equal(holders.length, 1, `${zip} has one holder in the saved file`);
      assert.equal(`sub_${outcomes.find((outcome) => outcome.zipClaimed)!.who}`, holders[0].id);
    }
  });
});
