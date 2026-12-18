import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-nurture-dashboard-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { writeDb } from "./db";
import { buildNurtureDashboard } from "./nurture-dashboard";
import type { AppointmentRecord, BorrowerLeadRecord } from "./types";

const HOUR = 60 * 60 * 1000;
const soon = new Date(Date.now() + 48 * HOUR).toISOString();

function lead(id: string): BorrowerLeadRecord {
  return {
    id,
    createdAt: new Date(Date.now() - HOUR).toISOString(),
    assignedLoId: "lo_list",
    crmLeadId: `crm_${id}`,
    answers: { loanProgram: "FHA", name: "Morgan Buyer", email: `${id}@borrowermail.com`, contactConsent: true },
    qualification: { leadQuality: "strong", urgency: "high", programScores: {}, recommendedNextStep: "Call", rationale: [] },
  };
}

function appointment(leadId: string, status?: AppointmentRecord["status"]): AppointmentRecord {
  return { id: `appt_${leadId}_${status ?? "live"}`, borrowerLeadId: leadId, loId: "lo_list", start: soon, end: soon, createdAt: new Date().toISOString(), ...(status ? { status } : {}) } as AppointmentRecord;
}

describe("the borrower list and cancelled calls", () => {
  writeDb((db) => {
    db.borrowerLeads.push(lead("booked"), lead("cancelled"), lead("rebooked"));
    db.appointments.push(appointment("booked"), appointment("cancelled", "cancelled"), appointment("rebooked", "cancelled"), { ...appointment("rebooked"), id: "appt_rebooked_new" });
  });
  const rows = buildNurtureDashboard("lo_list").rows;
  const row = (id: string) => rows.find((item) => item.leadId === id)!;
  const bookedPoints = (id: string) => row(id).leadScoreReasons.includes("Booked a call");

  it("counts a live call as booked", () => {
    assert.equal(row("booked").state, "Appointment booked");
    assert.ok(bookedPoints("booked"));
    assert.equal(row("booked").appointmentStart, soon);
  });

  it("does not count a cancelled call as booked, in the label, the score or the call time", () => {
    assert.notEqual(row("cancelled").state, "Appointment booked");
    assert.ok(!bookedPoints("cancelled"));
    assert.equal(row("cancelled").appointmentStart, undefined);
    assert.equal(row("cancelled").leadScore, row("booked").leadScore - 15);
  });

  it("still counts a new call booked after a cancelled one", () => {
    assert.equal(row("rebooked").state, "Appointment booked");
    assert.ok(bookedPoints("rebooked"));
  });
});
