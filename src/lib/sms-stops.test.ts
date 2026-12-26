import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isNumberStopped, numberStops, pushNumberKeyword } from "./sms-stops";
import type { DbShape } from "./types";

const PHONE = "5595550147";
const empty = () => ({ smsStops: [], consents: [], borrowerLeads: [], smsOptIns: [] }) as unknown as DbShape;
const lead = (id: string, phone = "(559) 555-0147") => ({ id, answers: { phone } }) as unknown as DbShape["borrowerLeads"][number];
const consent = (borrowerLeadId: string, granted: boolean, source: string, at: string) => ({ id: `${borrowerLeadId}-${at}`, borrowerLeadId, channel: "sms", granted, source, at }) as DbShape["consents"][number];

describe("the STOP list by number", () => {
  it("remembers a STOP from a number nobody knows, once, until START", () => {
    const db = empty();
    pushNumberKeyword(db, PHONE, "start");
    assert.equal(db.smsStops.length, 0, "a START with nothing to lift leaves no entry");
    pushNumberKeyword(db, PHONE, "stop");
    pushNumberKeyword(db, PHONE, "stop");
    assert.equal(db.smsStops.length, 1);
    assert.equal(isNumberStopped(db, "+1 (559) 555-0147"), true);
    assert.equal(isNumberStopped(db, "+1 (559) 555-0148"), false);
    pushNumberKeyword(db, PHONE, "start");
    assert.equal(isNumberStopped(db, PHONE), false);
    pushNumberKeyword(db, PHONE, "stop");
    assert.equal(isNumberStopped(db, PHONE), true);
    assert.equal(db.smsStops.length, 3);
  });

  it("keeps the order even when the server clock jumps back", () => {
    const db = empty();
    pushNumberKeyword(db, PHONE, "stop", new Date("2026-12-25T10:00:00Z"));
    pushNumberKeyword(db, PHONE, "start", new Date("2026-12-25T09:00:00Z"));
    assert.equal(isNumberStopped(db, PHONE), false);
    pushNumberKeyword(db, PHONE, "stop", new Date("2026-12-25T08:00:00Z"));
    assert.equal(isNumberStopped(db, PHONE), true);
  });

  it("a new form with the same number does not lift a STOP; other kinds of opt-out are not STOPs", () => {
    const db = empty();
    db.borrowerLeads.push(lead("old"), lead("new"));
    db.consents.push(consent("old", false, "sms_stop", "2026-12-01T00:00:00Z"), consent("new", true, "intake_form", "2026-12-20T00:00:00Z"));
    assert.equal(isNumberStopped(db, PHONE), true);
    assert.equal(numberStops(db).size, 1);
    db.consents.push(consent("old", true, "sms_start", "2026-12-21T00:00:00Z"));
    assert.equal(isNumberStopped(db, PHONE), false);
    const email = empty();
    email.borrowerLeads.push(lead("a"));
    email.consents.push(consent("a", false, "unsubscribe_link", "2026-12-01T00:00:00Z"));
    assert.equal(isNumberStopped(email, PHONE), false);
  });

  it("counts a loan officer's STOP too, and ignores numbers it cannot read", () => {
    const db = empty();
    db.smsOptIns.push({ id: "o1", phone: PHONE, granted: false, source: "sms_stop", at: "2026-12-01T00:00:00Z" });
    assert.equal(isNumberStopped(db, PHONE), true);
    assert.equal(isNumberStopped(db, undefined), false);
    assert.equal(isNumberStopped(db, "555-0147"), false);
  });
});
