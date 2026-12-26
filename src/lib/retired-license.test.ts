import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { isRetiredLicenseNumber } from "./retired-license";
import type { RevenueSubscriptionRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-retired-license-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

// In two parts so this file does not contain the numbers (see founder-license.test.ts).
const NMLS = ["787", "257"].join("");
const DRE = ["0185", "2847"].join("");

describe("a retired license number in saved data", async () => {
  const { readDb, writeDb, saveAgentOnboarding, dataFilePath } = await import("./db");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  const { publicOfficerPageForUser, publicOfficerPageForZip, validateOfficerProfileInput } = await import("./officer-profile");
  const { findZipOwnerSubscription, syncOfficerProfile } = await import("./crm");

  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  const paid = (id: string, ownerEmail: string, zip: string): RevenueSubscriptionRecord => {
    const now = new Date().toISOString();
    return { id, createdAt: now, startedAt: now, tier: "starter", status: "active", source: "stripe_webhook", ownerEmail, claimedZips: [zip], stripeSubscriptionId: `sub_${id}` };
  };

  it("recognizes only the retired numbers", () => {
    assert.equal(isRetiredLicenseNumber(NMLS), true);
    assert.equal(isRetiredLicenseNumber(`#${DRE}`), true);
    for (const other of ["1234567", "", undefined, null, `${NMLS}0`]) assert.equal(isRetiredLicenseNumber(other), false);
  });

  it("is refused on the profile form; another number is accepted", () => {
    const input = { fullName: "Jane Doe", phone: "(559) 512-0372" };
    const refused = validateOfficerProfileInput({ ...input, nmlsId: NMLS });
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.field, "nmlsId");
    assert.equal(validateOfficerProfileInput({ ...input, nmlsId: "1234567" }).ok, true);
  });

  it("is dropped when the data file is loaded and written; plan, ZIP code and other officers stay as they are", () => {
    writeDb((db) => {
      db.accounts = [
        { id: "u_retired", email: "retired@example.com", name: "John Roe" },
        { id: "u_other", email: "other@example.com", name: "Jane Doe" },
      ] as typeof db.accounts;
      db.revenueSubscriptions = [paid("a", "retired@example.com", "93291"), paid("b", "other@example.com", "93720")];
    });
    for (const [userId, email, nmlsId] of [["u_retired", "retired@example.com", NMLS], ["u_other", "other@example.com", "1234567"]]) {
      saveAgentOnboarding({
        ...draftOnboardingRecord(userId, email),
        officerProfile: { fullName: userId === "u_other" ? "Jane Doe" : "John Roe", nmlsId, phone: "5595120372", licenses: [{ state: "CA", type: "ca_dre", number: nmlsId === NMLS ? DRE : "01234567" }], slug: "x", updatedAt: new Date().toISOString() },
      });
      syncOfficerProfile(userId);
    }
    const file = dataFilePath("store.json");
    const saved = fs.readFileSync(file, "utf8");
    assert.ok(saved.includes(NMLS) && saved.includes(DRE), "the saved file starts with the numbers in it");
    const before = JSON.stringify(readDb().revenueSubscriptions);

    // A new process (or another one's write) reads the file again.
    fs.utimesSync(file, new Date(), new Date(Date.now() + 5_000));
    const db = readDb();
    const record = db.agentOnboarding.find((item) => item.userId === "u_retired");
    assert.equal(record?.officerProfile?.nmlsId, "");
    assert.deepEqual(record?.officerProfile?.licenses, [{ state: "CA", type: "ca_dre", number: undefined }]);
    assert.equal(record?.officerProfile?.fullName, "John Roe");
    assert.equal(db.loanOfficers.find((item) => item.id === "u_retired")?.nmlsId, "");

    assert.equal(publicOfficerPageForUser("u_retired"), null, "no page without an NMLS ID");
    assert.equal(publicOfficerPageForZip("93291"), null);
    assert.equal(findZipOwnerSubscription("93291")?.ownerEmail, "retired@example.com", "the ZIP code stays his");
    assert.equal(JSON.stringify(db.revenueSubscriptions), before);
    assert.equal(publicOfficerPageForUser("u_other")?.profile.nmlsId, "1234567");
    assert.equal(publicOfficerPageForUser("u_other")?.profile.licenses?.[0].number, "01234567");

    writeDb((store) => {
      store.processedKeys = [...store.processedKeys];
    });
    const rewritten = fs.readFileSync(file, "utf8");
    assert.ok(!rewritten.includes(NMLS) && !rewritten.includes(DRE), "the next save drops the numbers from the file");
  });
});
