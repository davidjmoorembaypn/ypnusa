import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-vault-view-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { recordConsent } from "./consent";
import { parseVaultFilter, sourceLabel, vaultCsv, vaultViewFor } from "./consent-vault-view";
import { parseCsv } from "./csv";
import { writeDb } from "./db";
import type { BorrowerLeadRecord } from "./types";

const lead = (id: string, officer: string, name: string, phone: string) =>
  ({ id, createdAt: "2026-12-29T18:00:00.000Z", assignedLoId: officer, crmLeadId: `crm_${id}`, answers: { loanProgram: "FHA", name, phone, email: `${id}@example.com` } }) as unknown as BorrowerLeadRecord;

const mine = { userId: "officer_1" };

describe("consent vault page", () => {
  before(() => {
    writeDb((db) => {
      db.borrowerLeads.push(lead("lead_a", "officer_1", "Pat Lee", "(559) 555-0147"), lead("lead_b", "officer_1", "=SUM(A1)", "559-555-0199"), lead("lead_c", "officer_2", "Other Person", "559-555-0147"));
    });
    recordConsent({ borrowerLeadId: "lead_a", channel: "sms", granted: true, source: "intake_form", textShown: "I agree to texts.", ipAddress: "203.0.113.7", at: "2026-12-29T18:00:00.000Z" });
    recordConsent({ borrowerLeadId: "lead_a", channel: "sms", granted: false, source: "sms_stop", at: "2026-12-30T18:00:00.000Z" });
    recordConsent({ borrowerLeadId: "lead_b", channel: "email", granted: true, source: "chat_assistant:chat_1", at: "2026-12-30T19:00:00.000Z" });
    recordConsent({ borrowerLeadId: "lead_c", channel: "email", granted: true, source: "intake_form", at: "2026-12-30T20:00:00.000Z" });
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("shows only the officer's own borrowers, newest first", () => {
    const view = vaultViewFor(mine);
    assert.deepEqual(view.rows.map((row) => row.leadId), ["lead_b", "lead_a", "lead_a"]);
    assert.equal(view.total, 3);
    assert.equal(view.intact, true);
    assert.equal(vaultViewFor({ userId: "officer_3" }).total, 0);
    assert.equal(vaultViewFor({ userId: "officer_2" }, { search: "Pat" }).rows.length, 0);
  });

  it("searches by name, email and phone, and filters by channel and answer", () => {
    const ids = (params: Record<string, string>) => vaultViewFor(mine, parseVaultFilter(params)).rows.map((row) => row.leadId);
    assert.deepEqual(ids({ q: "pat" }), ["lead_a", "lead_a"]);
    assert.deepEqual(ids({ q: "559.555.0199" }), ["lead_b"]);
    assert.deepEqual(ids({ q: "lead_b@example" }), ["lead_b"]);
    assert.deepEqual(ids({ channel: "sms", answer: "no" }), ["lead_a"]);
    assert.deepEqual(parseVaultFilter({ channel: "toString", answer: "maybe" }), {});
  });

  it("downloads safely, and says not recorded instead of guessing", () => {
    const [header, ...rows] = parseCsv(vaultCsv(vaultViewFor(mine)));
    const cell = (row: string[], name: string) => row[header.indexOf(name)];
    assert.equal(cell(rows[0], "Borrower"), "'=SUM(A1)");
    assert.equal(cell(rows[0], "IP address"), "not recorded");
    assert.equal(cell(rows[2], "IP address"), "203.0.113.7");
    assert.equal(cell(rows[2], "Exact wording shown"), "I agree to texts.");
    assert.equal(cell(rows[1], "Answer"), "No (opted out)");
  });

  it("flags a record changed after it was saved", () => {
    writeDb((db) => { db.consents[1].granted = true; });
    const view = vaultViewFor(mine);
    assert.equal(view.intact, false);
    assert.equal(view.changed, 1);
    assert.equal(view.rows.find((row) => row.status === "changed")?.leadId, "lead_a");
    writeDb((db) => { db.consents[1].granted = false; });
  });

  it("names every source, even an unknown one", () => {
    assert.equal(sourceLabel("chat_assistant:chat_9"), "Chat with Cerebro");
    assert.equal(sourceLabel("sms_reply:stop"), "Text reply");
    assert.equal(sourceLabel("something_new"), "something new");
  });
});
