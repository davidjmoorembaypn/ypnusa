import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-admin-zips-pg-"));
delete process.env.DATABASE_URL;

/** The same owner actions with production's setup: PostgreSQL decides who holds a ZIP code, the data file holds the plans. */
describe("ZIP code manager with the PostgreSQL ledger", async () => {
  const { writeDb, readDb } = await import("./db");
  const { JsonSubscriptionRepository, JsonTerritoryLedgerRepository } = await import("./repositories/json-repositories");
  const { Persistence } = await import("./repositories/persistence");
  const { replacePersistenceForTests, subscriptionRepository } = await import("./repositories");
  const { createPgliteClient, subscription } = await import("./repositories/test-support");
  const { refreshLedgerReadModel } = await import("./persistence/ledger-read-model");
  const { checkLedgerTerritory } = await import("./territory-ledger");
  const zips = await import("./admin-zips");
  const database = await createPgliteClient();
  const heldInPostgres = async () =>
    (await database.query<{ zip: string }>("select distinct zip from zip_claims where released_at is null order by zip")).rows.map((row) => row.zip);

  before(async () => {
    writeDb((db) => {
      db.revenueSubscriptions = [];
      db.demoRequests = [];
      db.accounts = [{ id: "acct_1", email: "lo@example.com", role: "mlo", createdAt: new Date().toISOString(), source: "email_signup" }];
    });
    let value: "json" | "postgres" = "json";
    const instance = new Persistence({
      modes: { ledger: "postgres", subscriptions: "shadow", warnings: [] },
      json: { subscriptions: new JsonSubscriptionRepository(), ledger: new JsonTerritoryLedgerRepository() },
      connect: async () => ({ ...database, close: async () => undefined }),
      authorityMarker: { read: () => value, write: (next) => void (value = next) },
      parityEveryMs: 0,
      log: () => undefined,
    });
    await replacePersistenceForTests(instance);
    assert.equal(await instance.start(), true);
    await refreshLedgerReadModel();
  });
  after(async () => {
    await replacePersistenceForTests(null);
    await database.close();
  });

  it("locks, releases, holds and releases again in both stores", async () => {
    assert.equal((await zips.lockZipFor("owner@example.com", "93618", "lo@example.com")).ok, true);
    assert.deepEqual(await heldInPostgres(), ["93618"]);
    assert.equal((await checkLedgerTerritory("93618")).available, false);
    assert.equal((await zips.releaseZip("owner@example.com", "93618")).ok, true);
    assert.deepEqual(await heldInPostgres(), []);
    assert.equal((await checkLedgerTerritory("93618")).available, true);

    assert.equal((await zips.holdZip("owner@example.com", "93618")).ok, true);
    const held = await checkLedgerTerritory("93618");
    assert.deepEqual([held.available, held.totalClaimed], [false, 0]);
    assert.doesNotMatch(held.message, /locked|claimed|taken/i);
    const paid = subscription({ ownerEmail: "lo@example.com" });
    assert.equal((await subscriptionRepository().saveWithZipClaim(paid, "93618")).zipClaimed, false);
    assert.equal((await zips.releaseZip("owner@example.com", "93618")).ok, true);
    assert.deepEqual(await heldInPostgres(), []);
    assert.equal(readDb().adminAudit.filter((entry) => entry.detail?.endsWith("(done)")).length, 4);
  });
});
