import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-past-clients-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { recordConsent } from "../consent";
import { readDb, writeDb } from "../db";
import { findPrivacyMatch } from "../privacy-requests";
import type { BorrowerLeadRecord } from "../types";
import { pastClientDraft } from "./drafts";
import { parsePastClients, readDate, readLtv, readRate } from "./import";
import { pastClientFlags } from "./rules";
import { importPastClients, markPastClient, pastClientList, removePastClients } from "./store";

const now = new Date("2026-12-30T20:00:00.000Z");
const average = { ratePct: 6.2, date: "2026-12-24" };
const officer = { name: "Jane Doe", nmlsId: "123456", company: "Valley Home Loans", companyNmlsId: "654321" };
const header = "borrowerName,propertyAddress,zipCode,loanAmount,estimatedRate,closeDate,ltvEstimate,email,phone";
const mine = { userId: "officer_1" };

describe("reading the file", () => {
  it("reads rates, loan-to-value and dates the ways spreadsheets write them", () => {
    assert.deepEqual(["6.875", "6.875%", "0.06875", "0.9%"].map(readRate), [6.875, 6.875, 6.875, 0.9]);
    assert.deepEqual(["68750", "abc", "-3", "0.3"].map(readRate), [undefined, undefined, undefined, undefined]);
    assert.deepEqual(["72", "72%", "0.72", "x"].map(readLtv), [72, 72, 72, undefined]);
    assert.deepEqual(["2021-03-14", "3/14/2021", "3-14-21", "2/30/2021", "2030-01-01"].map((raw) => readDate(raw, now)), ["2021-03-14", "2021-03-14", "2021-03-14", undefined, undefined]);
  });

  it("never keeps a column it doesn't know, or an SSN typed into one it does", () => {
    const result = parsePastClients(`${header},SSN,DOB\n"Pat Lee 123-45-6789","1 Main St",93618,"$310,000",7.5,2023-01-05,75,pat@example.com,(559) 555-0147,123-45-6789,1980-01-01\n`, now);
    assert.deepEqual(result.ignoredColumns, ["SSN", "DOB"]);
    assert.doesNotMatch(JSON.stringify(result.clients), /6789|1980/);
    assert.equal(result.clients[0].loanAmountUsd, 310000);
    assert.equal(result.clients[0].phone, "5595550147");
  });

  it("keeps clients apart when their names use another alphabet", () => {
    const names = parsePastClients("name\n李明\n王芳\nJosé Ruiz\nJOSÉ RUIZ\n", now).clients.map((client) => client.borrowerName);
    assert.deepEqual(names, ["李明", "王芳", "JOSÉ RUIZ"]);
  });

  it("says which rows and cells it could not use", () => {
    const result = parsePastClients(`${header}\n,1 Main St,93618,1,1,1,1,,\nPat Lee,2 Main St,93618,300000,banana,2023-01-05,75,,\n`, now);
    assert.deepEqual(result.skipped, [{ row: 2, reason: "no borrower name" }]);
    assert.deepEqual(result.blanked, [{ row: 3, column: "estimatedRate" }]);
    assert.ok(parsePastClients("foo,bar\n1,2", now).missingColumns.includes("borrowerName"));
  });
});

describe("who is worth a check-in", () => {
  it("flags at exactly 0.75 points or 20% equity, not below", () => {
    assert.deepEqual(pastClientFlags({ ratePct: 6.95, ltvPct: 80 }, average).map((flag) => flag.kind), ["rate_gap", "equity"]);
    assert.deepEqual(pastClientFlags({ ratePct: 6.94, ltvPct: 80.1 }, average), []);
  });

  it("makes no rate claim without a verified average", () => {
    assert.deepEqual(pastClientFlags({ ratePct: 12 }, null), []);
  });
});

describe("the draft", () => {
  it("names the officer and never a rate, saving, equity or payment", () => {
    const draft = pastClientDraft({ borrowerName: "Lee, Pat", zipCode: "93618" }, officer);
    assert.ok(draft.ok);
    assert.match(draft.body, /^Hi Pat,/);
    assert.match(draft.body, /NMLS #123456/);
    assert.match(draft.body, /not a commitment to lend/);
    assert.match(draft.text, /Reply STOP to opt out\.$/);
    assert.doesNotMatch(draft.body + draft.text, /%|\$|\brate|\bsav|equity|payment|refinanc|qualif/i);
  });

  it("is blocked without an NMLS ID or a license in the client's state", () => {
    assert.equal(pastClientDraft({ borrowerName: "Pat Lee" }, { name: "Jane Doe" }).ok, false);
    assert.equal(pastClientDraft({ borrowerName: "Pat Lee", zipCode: "10001" }, { ...officer, licenses: [{ state: "CA", type: "other" }] as never }).ok, false);
  });
});

describe("the list", () => {
  before(() => {
    writeDb((db) => {
      db.agentOnboarding.push({ userId: "officer_1", officerProfile: { fullName: "Jane Doe", nmlsId: "123456" } } as never);
      const lead = (id: string, loId: string, phone: string, email: string) => ({ id, createdAt: now.toISOString(), assignedLoId: loId, crmLeadId: `crm_${id}`, answers: { loanProgram: "FHA", name: id, phone, email, zip: "93618" } }) as unknown as BorrowerLeadRecord;
      db.borrowerLeads.push(lead("lead_yes", "officer_1", "559-555-0101", "yes@example.com"), lead("lead_other", "officer_2", "559-555-0102", "other@example.com"), lead("lead_out", "officer_1", "559-555-0103", "out@example.com"));
    });
    recordConsent({ borrowerLeadId: "lead_yes", channel: "sms", granted: true, source: "intake_form", textShown: "Texts are fine." });
    recordConsent({ borrowerLeadId: "lead_other", channel: "sms", granted: true, source: "intake_form", textShown: "Texts are fine." });
    recordConsent({ borrowerLeadId: "lead_out", channel: "email", granted: false, source: "email_unsubscribe_page" });
    importPastClients("officer_1", `${header}\nYes Texts,1 A St,93618,300000,7.5,2023-01-05,70,,5595550101\nOther Lead,2 A St,93618,300000,7.5,2023-01-05,70,,5595550102\nOpted Out,3 A St,93618,300000,7.5,2023-01-05,70,out@example.com,5595550103\nNo Reason,4 A St,93618,300000,5,2023-01-05,95,,\n`, now);
    importPastClients("officer_2", `${header}\nSecret Person,9 B St,93618,300000,9,2023-01-05,50,,\n`, now);
  });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("shows each officer only their own clients", () => {
    assert.equal(pastClientList(mine, average, now).total, 4);
    assert.doesNotMatch(JSON.stringify(pastClientList(mine, average, now)), /Secret/);
    const theirs = readDb().pastClients.find((client) => client.ownerUserId === "officer_2")!;
    assert.equal(markPastClient("officer_1", theirs.id, "contacted", now), false);
  });

  it("offers a text only with recorded consent given to this officer", () => {
    const list = pastClientList(mine, average, now);
    const by = (name: string) => list.worthACheckIn.find((client) => client.name === name);
    assert.equal(by("Yes Texts")?.textPermission, "ok");
    assert.equal(by("Other Lead")?.textPermission, "no_consent");
    assert.equal(pastClientList(mine, average, new Date("2026-12-31T09:00:00.000Z")).worthACheckIn.find((client) => client.name === "Yes Texts")?.textPermission, "later");
  });

  it("leaves someone who unsubscribed alone", () => {
    const list = pastClientList(mine, average, now);
    assert.deepEqual(list.doNotContact.map((client) => client.name), ["Opted Out"]);
    assert.equal(list.doNotContact[0].draft, undefined);
    assert.equal(list.others, 1);
  });

  it("updates instead of doubling, keeps marks and never brings back a do-not-contact", () => {
    const id = pastClientList(mine, average, now).worthACheckIn.find((client) => client.name === "Yes Texts")!.id;
    assert.equal(markPastClient("officer_1", id, "do_not_contact", now), true);
    const again = importPastClients("officer_1", `${header}\nyes texts,1 A St.,93618,,8,,,,5595550101\nYes Texts,77 New Home Rd,93618,1000,8,,60,,5595550101\n`, now);
    assert.deepEqual([again.added, again.updated], [1, 1]);
    assert.equal(readDb().pastClients.find((client) => client.id === id)?.loanAmountUsd, 300000);
    assert.ok(!pastClientList(mine, average, now).worthACheckIn.some((client) => /yes texts/i.test(client.name)));
    removePastClients("officer_1");
    const left = readDb().pastClients.filter((client) => client.ownerUserId === "officer_1");
    assert.ok(left.length === 2 && left.every((client) => client.doNotContactAt && client.loanAmountUsd === undefined));
    assert.equal(readDb().pastClients.filter((client) => client.ownerUserId === "officer_2").length, 1);
  });

  it("leaves the person alone on every loan with the same phone or email", () => {
    importPastClients("officer_3", `${header}\nSam Two,1 C St,93618,300000,8,2023-01-05,60,sam@example.com,5595550190\nSam Two,2 C St,93618,300000,8,2023-01-05,60,sam@example.com,\nSam Two,3 C St,93618,300000,8,2023-01-05,60,,5595550190\n`, now);
    const viewer = { userId: "officer_3" };
    const list = pastClientList(viewer, average, now);
    assert.equal(list.worthACheckIn.length, 3);
    markPastClient("officer_3", list.worthACheckIn.find((client) => client.address === "1 C St")!.id, "do_not_contact", now);
    const after = pastClientList(viewer, average, now);
    assert.equal(after.worthACheckIn.length, 0);
    assert.ok(after.doNotContact.length === 3 && after.doNotContact.every((client) => !client.draft && !client.emailOk && client.textPermission === "stopped"));
  });

  it("is included in a privacy request", () => {
    assert.equal(findPrivacyMatch(readDb(), { phone: "559-555-0101" }).ids.pastClients.length, 2);
  });
});
