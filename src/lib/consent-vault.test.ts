import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { consentRecordsForCapture } from "./consent";
import { appendToVault, consentIp, emptyConsentChain, eraseDetail, markErased, vaultEntryStatus, verifyConsentVault } from "./consent-vault";
import type { ConsentRecord, DbShape } from "./types";

type Vault = Pick<DbShape, "consents" | "consentChain">;

function entry(n: number): ConsentRecord {
  return { id: `c${n}`, borrowerLeadId: `lead${n}`, channel: "sms", granted: true, source: "intake_form", textShown: `Wording ${n}`, ipAddress: "203.0.113.7", at: `2026-12-0${n}T12:00:00.000Z` };
}

function vault(count = 4): Vault {
  const db: Vault = { consents: [], consentChain: emptyConsentChain() };
  for (let n = 1; n <= count; n += 1) appendToVault(db, entry(n));
  return db;
}

describe("consent vault", () => {
  it("is intact when nothing changed, including after a save and reload", () => {
    const db: Vault = JSON.parse(JSON.stringify(vault()));
    const check = verifyConsentVault(db);
    assert.equal(check.intact, true);
    assert.equal(check.links, 4);
  });

  it("detects any changed field, and says where", () => {
    const edits: Array<(record: ConsentRecord) => void> = [
      (record) => { record.granted = false; },
      (record) => { record.at = "2026-12-01T00:00:00.000Z"; },
      (record) => { record.textShown = "Other wording"; },
      (record) => { record.ipAddress = "198.51.100.1"; },
      (record) => { delete record.ipAddress; },
      (record) => { record.borrowerLeadId = "lead9"; },
      (record) => { record.source = "chat_assistant"; },
      (record) => { delete record.textShown; delete record.ipAddress; delete record.sealSalt; },
    ];
    for (const [index, edit] of edits.entries()) {
      const db = vault();
      edit(db.consents[1]);
      const check = verifyConsentVault(db);
      assert.equal(check.intact, false, `edit ${index}`);
      assert.equal(check.brokenAt, 2, `edit ${index}`);
      assert.equal(vaultEntryStatus(db.consents[1]), "changed");
      assert.equal(vaultEntryStatus(db.consents[2]), "verified");
    }
  });

  it("detects a removed entry, the newest one included", () => {
    const middle = vault();
    middle.consents.splice(1, 1);
    assert.equal(verifyConsentVault(middle).brokenAt, 2);
    const newest = vault();
    newest.consents.pop();
    assert.equal(verifyConsentVault(newest).brokenAt, 4);
  });

  it("detects a removed seal: the entry can't pass as an old one", () => {
    const db = vault();
    delete db.consents[2].seal;
    assert.equal(verifyConsentVault(db).intact, false);
  });

  it("a privacy erase keeps the chain whole and leaves nothing personal behind", () => {
    const db = vault();
    const [gone] = db.consents.splice(1, 1);
    markErased(db, gone);
    eraseDetail(db.consents[1]);
    const check = verifyConsentVault(db);
    assert.equal(check.intact, true);
    assert.equal(check.erased, 1);
    assert.equal(vaultEntryStatus(db.consents[1]), "verified_detail_erased");
    assert.doesNotMatch(JSON.stringify(db.consentChain), /lead2|Wording|203\.0/);
    // Putting wording back on an erased entry is a change.
    db.consents[1].textShown = "Wording 3";
    assert.equal(verifyConsentVault(db).intact, false);
  });

  it("entries from before the chain are counted as not recorded, never as verified", () => {
    const db = vault(2);
    db.consents.unshift(entry(9));
    const check = verifyConsentVault(db);
    assert.equal(check.intact, true);
    assert.equal(check.notRecorded, 1);
    assert.equal(vaultEntryStatus(db.consents[0]), "not_recorded");
  });

  it("wording this server can't decrypt is unreadable, not tampered with", () => {
    const db = vault(1);
    db.consents[0].textShown = "enc:v1:abc:def:ghi";
    assert.equal(vaultEntryStatus(db.consents[0]), "unreadable");
    assert.equal(verifyConsentVault(db).unreadable, 1);
  });

  it("stores only real IP addresses", () => {
    assert.equal(consentIp("203.0.113.7"), "203.0.113.7");
    assert.equal(consentIp("::ffff:203.0.113.7"), "203.0.113.7");
    assert.equal(consentIp("2001:DB8::1"), "2001:db8::1");
    assert.equal(consentIp("2001:db8::192.0.2.1"), "2001:db8::192.0.2.1");
    for (const bad of [undefined, "", "unknown", "999.1.1.1", "<script>", "1.2.3", ":", "2001:::1", "fe80::1%eth0"]) assert.equal(consentIp(bad), undefined);
  });

  it("a capture stores the IP address, the form version and the exact wording", () => {
    const base = { borrowerLeadId: "l1", consented: true, email: "a@example.com", phone: "5595550100" };
    const [record] = consentRecordsForCapture({ ...base, capture: { source: "intake_form", textShown: "May we text you?", ipAddress: "203.0.113.7" } });
    assert.equal(record.ipAddress, "203.0.113.7");
    assert.equal(record.textShown, "May we text you?");
    assert.match(record.textVersion ?? "", /^v_/);
    const [unknown] = consentRecordsForCapture({ ...base, capture: { source: "lead_webhook", ipAddress: "unknown" } });
    assert.equal("ipAddress" in unknown, false);
  });
});
