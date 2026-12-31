import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-past-emails-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { readDb, writeDb } from "../db";
import type { SendEmailInput } from "../email";
import type { AgentOnboardingRecord, LoanOfficerRecord } from "../types";
import { AUTO_EMAIL_STATEMENT, MAX_PER_DAY, pastClientToken, runPastClientEmails, setAutoEmails, unsubscribePastClient, unsubscribeRef } from "./auto-emails";
import { importPastClients, removePastClients } from "./store";

after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

/** A Wednesday, 10 AM in California. */
const now = new Date("2026-12-30T18:00:00.000Z");
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const header = "borrowerName,propertyAddress,zipCode,loanAmount,estimatedRate,closeDate,ltvEstimate,email";
const row = (name: string, email = `${name.toLowerCase()}@example.com`, zip = "93291", closed = "2023-10-12") => `${name} Test,${name} St,${zip},310000,7.9,${closed},82,${email}`;

let mail: SendEmailInput[] = [];
const deps = {
  send: async (input: SendEmailInput) => { mail.push(input); return { sent: true }; },
  average: async () => ({ ratePct: 6.2, date: "2026-12-24" }),
  prices: async () => new Map(),
};
const run = (at = now, more = {}) => runPastClientEmails(at, { ...deps, ...more });
const upload = (...rows: string[]) => importPastClients("officer_1", `${header}\n${rows.join("\n")}\n`, now);

beforeEach(() => {
  mail = [];
  writeDb((db) => {
    db.pastClients = [];
    db.borrowerLeads = [];
    db.loanOfficers = [{ id: "lo_1", name: "Jane Doe", email: "jane@example.com", nmlsId: "123456", entitlementTier: "pro", entitlementStatus: "active" } as unknown as LoanOfficerRecord];
    db.agentOnboarding = [{ userId: "officer_1", email: "jane@example.com", officerProfile: { fullName: "Jane Doe", nmlsId: "123456", phone: "5595550100", licenses: [{ state: "CA", type: "mlo" }] } } as unknown as AgentOnboardingRecord];
  });
});

describe("automatic check-in emails", () => {
  it("send nothing until the officer turns them on, and stop when they turn them off", async () => {
    upload(row("Ann"));
    assert.equal(await run(), 0);
    setAutoEmails("officer_1", true, now);
    assert.equal(readDb().agentOnboarding[0].pastClientEmails?.statement, AUTO_EMAIL_STATEMENT);
    setAutoEmails("officer_1", false, now);
    assert.equal(await run(), 0);
    setAutoEmails("officer_1", true, now);
    assert.equal(await run(), 1);
  });

  it("carry the officer, the ad notice, an address and a way out, and never the reason", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("Ann"));
    await run();
    const [email] = mail;
    assert.equal(email.to, "ann@example.com");
    assert.equal(email.replyTo, "jane@example.com");
    assert.equal(email.fromName, "Jane Doe");
    assert.match(email.html, /NMLS #123456/);
    assert.match(email.html, /This is an advertisement/);
    assert.match(email.html, /Dinuba/);
    assert.match(email.html, /unsubscribe\?p=/);
    assert.ok(email.headers?.["List-Unsubscribe-Post"]);
    assert.doesNotMatch(email.html, /\d(\.\d+)?%|\brates?\b(?! quotes)|equity|saving|\$\d|qualif/i);
  });

  it("write once to a person in six months, even with two loans", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("Ann"), `Ann Test,Other Ave,93291,200000,8.1,2022-01-01,70,ann@example.com`);
    assert.equal(await run(), 1);
    assert.equal(await run(later(1)), 0);
    assert.equal(await run(later(100)), 0);
    assert.equal(await run(later(182)), 1);
  });

  it("leave out new loans, other states, unknown states, and people the officer just reached", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("New", undefined, "93291", "2026-11-01"), row("Texan", undefined, "75001"), row("Nowhere", undefined, ""), row("Called"), row("Ok"));
    writeDb((db) => { db.pastClients.find((c) => c.borrowerName === "Called Test")!.contactedAt = later(-100).toISOString(); });
    assert.equal(await run(), 1);
    assert.equal(mail[0].to, "ok@example.com");
  });

  it("go out on weekdays in working hours only, a few a day", async () => {
    setAutoEmails("officer_1", true, now);
    upload(...Array.from({ length: MAX_PER_DAY + 5 }, (_, i) => row(`P${i}`)));
    assert.equal(await run(new Date("2026-12-30T15:00:00.000Z")), 0, "7 AM");
    assert.equal(await run(new Date("2027-01-02T18:00:00.000Z")), 0, "Saturday");
    assert.equal(await run(), MAX_PER_DAY);
    assert.equal(await run(new Date("2026-12-30T19:00:00.000Z")), 0);
    assert.equal(await run(later(1)), 5);
  });

  it("need a plan that includes the list", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("Ann"));
    writeDb((db) => { db.loanOfficers[0].entitlementStatus = "canceled"; });
    assert.equal(await run(), 0);
  });

  it("try again later when the mail service fails, without losing anyone", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("Ann"));
    assert.equal(await run(now, { send: async () => ({ sent: false }) }), 0);
    assert.equal(await run(), 1);
  });

  it("stop for someone who unsubscribed, even from another loan officer", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("Ann"));
    writeDb((db) => { db.pastClients.push({ id: "past_x", ownerUserId: "officer_2", importedAt: "", borrowerName: "A", email: "ann@example.com", doNotContactAt: now.toISOString() }); });
    assert.equal(await run(), 0);
  });
});

describe("the unsubscribe link", () => {
  it("works once signed, and holds after the list is removed and uploaded again", async () => {
    setAutoEmails("officer_1", true, now);
    upload(row("Ann"));
    const ref = unsubscribeRef(readDb().pastClients[0]);
    assert.equal(unsubscribePastClient(ref, "wrong"), "invalid");
    assert.equal(unsubscribePastClient("bm9wZQ", pastClientToken("other")), "invalid");
    removePastClients("officer_1");
    assert.equal(readDb().pastClients.length, 0);
    assert.equal(unsubscribePastClient(ref, pastClientToken(ref), now), "unsubscribed");
    assert.equal(unsubscribePastClient(ref, pastClientToken(ref), now), "unsubscribed");
    assert.equal(readDb().pastClients.length, 1);
    assert.doesNotMatch(JSON.stringify(readDb().pastClients), /ann@/i);
    upload(row("Ann"));
    assert.equal(await run(), 0);
  });

  it("marks the client on the officer's own list", () => {
    upload(row("Ann"));
    const ref = unsubscribeRef(readDb().pastClients[0]);
    unsubscribePastClient(ref, pastClientToken(ref), now);
    assert.equal(readDb().pastClients[0].doNotContactAt, now.toISOString());
  });
});
