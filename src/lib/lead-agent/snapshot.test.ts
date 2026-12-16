import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-lead-snapshot-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { readDb, writeDb } from "../db";
import { leadScoreGroups } from "../scoring/lead-score";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "../types";
import { recordDueSnapshots, recordDueSnapshotsSafely, SNAPSHOT_VERSION } from "./snapshot";
import { appointmentRecord, chatRecord, crmRecord, DAY_MS, daysAgo, leadRecord, message, NOW } from "./test-fixtures";

function officer(overrides: Partial<LoanOfficerRecord> = {}): LoanOfficerRecord {
  return { ...readDb().loanOfficers[0], id: "lo_1", name: "Dana Reyes", email: "dana@valleyhomeloans.com", ...overrides };
}

function seed(leads: BorrowerLeadRecord[], officers: LoanOfficerRecord[] = [officer()]) {
  writeDb((db) => {
    db.loanOfficers = officers;
    db.borrowerLeads = leads;
    db.crmLeads = leads.map((lead) => crmRecord(lead.id));
    db.chatSessions = [chatRecord("a", [message("user", daysAgo(8)), message("user", daysAgo(8)), message("user", daysAgo(7))])];
    db.appointments = [appointmentRecord("a")];
    db.cerebroActions = [];
  });
}

const stored = (id: string) => readDb().borrowerLeads.find((lead) => lead.id === id);

describe("recordDueSnapshots", () => {
  beforeEach(() => seed([]));
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("records a snapshot for a lead between 7 and 14 days old", () => {
    const lead = leadRecord("a", { createdAt: daysAgo(8) });
    seed([lead]);
    assert.deepEqual(recordDueSnapshots(NOW), { recorded: 1 });
    const db = readDb();
    const groups = leadScoreGroups({ lead, chat: db.chatSessions[0], hasAppointment: true, now: NOW });
    assert.deepEqual(stored("a")?.readinessSnapshot, {
      version: SNAPSHOT_VERSION,
      takenAt: NOW.toISOString(),
      timeline: groups.timeline,
      engagement: groups.engagement,
      booked: groups.booked,
      reachable: groups.reachable,
      readiness: groups.readiness,
    });
    assert.equal(stored("a")?.readinessSnapshot?.timeline, 25);
    assert.equal(stored("a")?.readinessSnapshot?.booked, 15);
  });

  it("leaves a lead younger than 7 days or older than 14 days alone", () => {
    seed([leadRecord("young", { createdAt: daysAgo(6) }), leadRecord("old", { createdAt: daysAgo(15) })]);
    assert.deepEqual(recordDueSnapshots(NOW), { recorded: 0 });
    assert.equal(stored("young")?.readinessSnapshot, undefined);
    assert.equal(stored("old")?.readinessSnapshot, undefined);
  });

  it("does not rewrite the store when no lead is due", () => {
    seed([leadRecord("young", { createdAt: daysAgo(6) }), leadRecord("t", { createdAt: daysAgo(8) }, { name: "Test Borrower" })]);
    const file = path.join(dataDir, "store.json");
    const before = fs.statSync(file, { bigint: true });
    assert.deepEqual(recordDueSnapshots(NOW), { recorded: 0 });
    const after = fs.statSync(file, { bigint: true });
    assert.equal(after.mtimeNs, before.mtimeNs);
    assert.equal(after.ino, before.ino);
  });

  it("never overwrites a snapshot", () => {
    seed([leadRecord("a", { createdAt: daysAgo(8) })]);
    recordDueSnapshots(NOW);
    const first = stored("a")?.readinessSnapshot;
    assert.deepEqual(recordDueSnapshots(new Date(NOW.getTime() + DAY_MS)), { recorded: 0 });
    assert.deepEqual(stored("a")?.readinessSnapshot, first);
  });

  it("skips test leads and demo officers' leads", () => {
    seed(
      [leadRecord("t", { createdAt: daysAgo(8) }, { name: "Test Borrower" }), leadRecord("d", { createdAt: daysAgo(8), assignedLoId: "lo_demo" })],
      [officer(), officer({ id: "lo_demo", email: "demo@loanapilot.ai" })],
    );
    assert.deepEqual(recordDueSnapshots(NOW), { recorded: 0 });
  });

  it("still records a lead whose officer has no record of their own, such as the house account", () => {
    seed([leadRecord("x", { createdAt: daysAgo(8), assignedLoId: "lo_house_like" })]);
    assert.deepEqual(recordDueSnapshots(NOW), { recorded: 1 });
  });

  it("skips a lead with an unreadable createdAt without throwing", () => {
    seed([leadRecord("bad", { createdAt: "garbage" })]);
    assert.deepEqual(recordDueSnapshots(NOW), { recorded: 0 });
  });

  it("stamps the snapshot with version 1 of the points table", () => {
    assert.equal(SNAPSHOT_VERSION, 1);
  });

  it("stores no ZIP code, name or contact detail", () => {
    seed([leadRecord("a", { createdAt: daysAgo(8) }, { zip: "93291" })]);
    recordDueSnapshots(NOW);
    assert.deepEqual(Object.keys(stored("a")?.readinessSnapshot ?? {}).sort(), ["booked", "engagement", "reachable", "readiness", "takenAt", "timeline", "version"]);
  });
});

describe("recordDueSnapshotsSafely", () => {
  it("returns the count when the snapshot step works", () => {
    assert.equal(recordDueSnapshotsSafely(NOW, () => ({ recorded: 3 })), 3);
  });

  it("returns 0 instead of throwing when the snapshot step fails", () => {
    const logged: unknown[] = [];
    const count = recordDueSnapshotsSafely(
      NOW,
      () => {
        throw new Error("store unavailable");
      },
      (error) => logged.push(error),
    );
    assert.equal(count, 0);
    assert.equal(logged.length, 1);
  });
});
