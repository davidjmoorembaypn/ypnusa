import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, it } from "node:test";
import { toCsv } from "./csv";

process.env.LOANPILOT_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-admin-leads-"));

/* eslint-disable @typescript-eslint/no-require-imports */
const { readDb, writeDb } = require("./db") as typeof import("./db");
const { cleanFilters, leadDetail, leadFeed, leadKpis, leadRows, zipRows } = require("./admin-leads") as typeof import("./admin-leads");
const { countZipCheck, flushZipChecks, mergeZipChecks } = require("./zip-checks") as typeof import("./zip-checks");
const { activeSponsors, submitSponsorApplication, updateSponsor } = require("./admin-controls") as typeof import("./admin-controls");
const { emitTerritoryViewed } = require("./events/app-events") as typeof import("./events/app-events");
/* eslint-enable @typescript-eslint/no-require-imports */

const NOW = new Date("2026-12-19T20:00:00Z");
const at = "2026-12-18T18:00:00.000Z";
const message = (role: "user" | "assistant", content: string) => ({ id: content.slice(0, 8), role, content, createdAt: at });

describe("the leads tab", () => {
  beforeEach(() => {
    flushZipChecks();
    writeDb((db) => {
      const qualification = { programScores: {}, leadQuality: "strong" as const, urgency: "high" as const, recommendedNextStep: "", rationale: [] };
      db.borrowerLeads = [
        {
          id: "lead_1",
          createdAt: at,
          answers: { loanProgram: "VA", name: "=SUM(A1)", email: "b@example.com", zip: "93618", timeline: "lt_30" },
          qualification,
          assignedLoId: db.loanOfficers[0].id,
          crmLeadId: "crm_1",
        },
      ];
      db.crmLeads = [];
      db.appointments = [];
      db.cerebroActions = [];
      const base = { createdAt: at, updatedAt: at, status: "active" as const };
      db.chatSessions = [
        {
          ...base,
          id: "chat_1",
          mode: "lead_qualification",
          borrowerLeadId: "lead_1",
          messages: [message("user", "We inherited a house"), message("assistant", "I can help")],
          capturedFields: { zip: "93618", priceRange: "around $380,000" },
        },
        { ...base, id: "chat_private", mode: "mlo_dashboard", messages: [message("user", "private officer question")], capturedFields: {} },
        { ...base, id: "chat_empty", mode: "public_site", messages: [message("assistant", "Hi")], capturedFields: {} },
      ];
      db.consents = [
        { id: "c1", borrowerLeadId: "lead_1", channel: "sms", granted: true, source: "intake_form", at },
        { id: "c2", borrowerLeadId: "lead_1", channel: "sms", granted: false, source: "sms_stop", at: "2026-12-18T19:00:00.000Z" },
      ];
      db.zipCheckDays = [
        { day: "2026-12-19", zip: "93618", open: 2, claimed: 1 },
        { day: "2026-12-14", zip: "93291", open: 1, claimed: 0 },
        { day: "2026-11-25", zip: "93291", open: 5, claimed: 0 },
      ];
    });
  });

  it("never shows a loan officer's private dashboard chat or an empty chat", () => {
    const ids = leadFeed(readDb(), cleanFilters({}), NOW).map((item) => item.id);
    assert.ok(ids.includes("lead_1") && ids.includes("chat_1"));
    assert.ok(!ids.includes("chat_private") && !ids.includes("chat_empty"));
    assert.equal(leadDetail(readDb(), "chat", "chat_private", NOW), null);
    assert.equal(leadDetail(readDb(), "lead", "nope", NOW), null);
  });

  it("filters by kind, ZIP code and program", () => {
    const ids = (input: Record<string, string>) => leadFeed(readDb(), cleanFilters(input), NOW).map((item) => item.id);
    assert.deepEqual(ids({ show: "lead" }), ["lead_1"]);
    assert.deepEqual(ids({ show: "zip", zip: "93618" }), ["2026-12-19-93618"]);
    assert.deepEqual(ids({ program: "VA" }), ["lead_1"]);
    assert.deepEqual(ids({ program: "HEIR" }).sort(), ["chat_1", "lead_1"]);
    assert.deepEqual(ids({ program: "FHA" }), []);
    assert.deepEqual(cleanFilters({ show: "constructor", zip: "9361", program: "x" }), { kind: "all", zip: "", program: "" });
  });

  it("shows the handoff, the newest consent and the conversation", () => {
    const detail = leadDetail(readDb(), "lead", "lead_1", NOW)!;
    const summary = Object.fromEntries(detail.summary);
    assert.deepEqual([summary.Program, summary["Price range"], summary.Area, summary.Timeline], ["VA", "around $380,000", "93618 · Dinuba, CA", "Under 30 days"]);
    assert.match(Object.fromEntries(detail.consent).Texts, /^No, opted out/);
    assert.equal(Object.fromEntries(detail.consent).Email, "No record");
    assert.equal(detail.messages.length, 2);
  });

  it("adds up the numbers at the top", () => {
    const kpis = leadKpis(readDb(), NOW);
    assert.deepEqual(kpis.checks, { today: 3, week: 4, month: 9 });
    assert.deepEqual(kpis.topZips.map((item) => [item.zip, item.count]), [["93291", 6], ["93618", 3]]);
    assert.ok(kpis.averageReadiness! >= 0 && kpis.averageReadiness! <= 100);
  });

  it("makes spreadsheet rows that can't run a formula", () => {
    const rows = leadRows(readDb(), NOW);
    assert.equal(rows[0]["Text consent"], "No, opted out");
    assert.match(toCsv(["Name"], rows), /'=SUM/);
    assert.equal(zipRows(readDb())[0].Checks, "3");
  });
});

describe("ZIP code check counts", () => {
  beforeEach(() => {
    flushZipChecks();
    writeDb((db) => {
      db.zipCheckDays = [];
    });
  });

  it("counts checks together and keeps only the day, ZIP code and totals", () => {
    countZipCheck("93618", true);
    countZipCheck("93618", false);
    emitTerritoryViewed("93618", true);
    emitTerritoryViewed("not a zip", true);
    assert.equal(readDb().zipCheckDays.length, 0);
    flushZipChecks();
    const rows = readDb().zipCheckDays;
    assert.equal(rows.length, 1);
    assert.deepEqual(Object.keys(rows[0]).sort(), ["claimed", "day", "open", "zip"]);
    assert.deepEqual([rows[0].open, rows[0].claimed], [2, 1]);
  });

  it("drops counts older than 90 days", () => {
    const db = { zipCheckDays: [{ day: "2026-01-01", zip: "93618", open: 1, claimed: 0 }] };
    mergeZipChecks(db, [{ day: "2026-12-19", zip: "93618", open: 1, claimed: 0 }], NOW.getTime());
    assert.deepEqual(db.zipCheckDays.map((row) => row.day), ["2026-12-19"]);
  });
});

describe("law firm applications", () => {
  const firm = {
    id: "",
    firmName: "Valley Probate Law",
    attorneyName: "Pat Example",
    officeCity: "Visalia",
    officeState: "ca",
    website: "https://valley.example.com",
    blurb: "",
    area: "Tulare County",
    plan: "Regional Metro Sponsorship",
    barNumber: "123456",
    barState: "CA",
    contactEmail: "pat@example.com",
    contactPhone: "559-555-0100",
    confirmed: true,
  };
  const ME = "owner@example.com";
  const sponsors = () => readDb().adminControls.sponsors;
  beforeEach(() => {
    writeDb((db) => {
      db.adminControls.sponsors = [];
    });
  });

  it("waits for approval and is public only after it", () => {
    const result = submitSponsorApplication(firm);
    assert.deepEqual([result.ok, result.saved], [true, true], result.message);
    assert.equal(activeSponsors().length, 0);
    assert.deepEqual([sponsors()[0].pending, sponsors()[0].active, sponsors()[0].exclusive], [true, false, true]);
    assert.equal(updateSponsor(ME, sponsors()[0].id, "activate").ok, true);
    assert.equal(activeSponsors().length, 1);
    assert.equal(sponsors()[0].pending, undefined);
  });

  it("saves a repeated application once", () => {
    submitSponsorApplication(firm);
    assert.deepEqual([submitSponsorApplication(firm).saved, sponsors().length], [false, 1]);
  });

  it("refuses an incomplete application", () => {
    for (const bad of [{ confirmed: false }, { barNumber: "" }, { website: "http://x.com" }, { plan: "free" }, { contactEmail: "x" }, { contactPhone: "555" }, { area: "" }]) {
      assert.equal(submitSponsorApplication({ ...firm, ...bad }).ok, false, JSON.stringify(bad));
    }
    assert.equal(sponsors().length, 0);
  });

  it("won't publish a second firm where one bought the area to itself", () => {
    submitSponsorApplication(firm);
    submitSponsorApplication({ ...firm, plan: "County Probate Guide Spotlight", website: "https://other.example.com", area: "tulare county" });
    const [first, second] = sponsors().map((item) => item.id);
    assert.equal(updateSponsor(ME, first, "activate").ok, true);
    assert.equal(updateSponsor(ME, second, "activate").ok, false);
    assert.equal(activeSponsors().length, 1);
  });
});
