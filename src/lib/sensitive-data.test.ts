import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { removeSensitiveData, scrubSensitive } from "./sensitive-data";

const now = new Date("2026-12-29T12:00:00Z");

function gone(text: string, secret: RegExp, kind: string) {
  const result = removeSensitiveData(text, now);
  assert.doesNotMatch(result.text, secret, `${text} -> ${result.text}`);
  assert.ok(result.removed.includes(kind as never), `${text}: ${result.removed.join(",")}`);
}
function kept(text: string) {
  assert.deepEqual(removeSensitiveData(text, now), { text, removed: [] });
}

describe("sensitive data", () => {
  it("removes Social Security numbers however they are written", () => {
    for (const text of [
      "123-45-6789", "my ssn is 123 45 6789", "it's 123.45.6789 ok", "123–45–6789", "123456789", "SSN: 123456789",
      "social security number 123-456-789", "my social is 1 2 3 4 5 6 7 8 9", "last 4 of my social: 6789", "6789 is the last four of my social",
      "SS# 123456789 thanks", "123 - 45 - 6789",
    ]) gone(text, /6789|7 8 9|456-789/, "ssn");
  });

  it("removes birth dates", () => {
    for (const text of [
      "DOB 04/12/1985", "I was born on April 12, 1985", "my date of birth is 1985-04-12", "born in 1985", "birthday: 12 April 1985",
      "04/12/1985", "April 12, 1985", "4/12/85", "4-12-1985 is my birthday", "dob: 04121985",
    ]) gone(text, /85/, "birth_date");
  });

  it("removes bank account, routing and card numbers", () => {
    for (const text of ["account number 12345678", "routing 021000021", "4111 1111 1111 1111", "4111111111111111", "my checking account is 0012345678", "3782 822463 10005"])
      gone(text, /1111|21000021|2345678|10005/, "account_number");
  });

  it("keeps what an officer needs to reach the borrower and size the loan", () => {
    for (const text of [
      "Call me at 559-555-0142", "5595550142", "(559) 555-0142", "+1 559 555 0142", "+44 20 7946 0958", "1-559-555-0142",
      "my social media manager is 5595550142", "93722-1234", "93722 5595550142", "$450,000", "$450000000", "450000", "NMLS 1234567", "NMLS# 787000",
      "closing 03/15/2027", "we want to move by June 2027", "3/15/2027", "jane.1985@example.com", "built in 1985", "The home was built 04/12/1985 I think",
      "credit score 720", "I owe 212,000 at 3.25%", "we have a newborn", "my loan is 450000", "I bank at Chase, account open since 2010",
    ]) kept(text);
  });

  it("handles several in one message and leaves the rest", () => {
    const result = removeSensitiveData("I'm Jane, 559-555-0142, ssn 123-45-6789, dob 4/12/1985, looking around $400k", now);
    assert.match(result.text, /Jane, 559-555-0142/);
    assert.match(result.text, /\$400k/);
    assert.deepEqual(new Set(result.removed), new Set(["ssn", "birth_date"]));
  });

  it("does not take a phone number or closing date that sits next to one", () => {
    assert.equal(scrubSensitive("559 555 0142 is my cell, social 123-45-6789"), "559 555 0142 is my cell, social [Social Security number removed]");
    const thisYear = new Date().getUTCFullYear();
    for (const year of [thisYear - 1, thisYear, thisYear + 1]) {
      assert.ok(scrubSensitive(`closing 3/15/${year}, born in 1985`).startsWith(`closing 3/15/${year}, born in [birth`), String(year));
    }
  });

  it("is safe to run twice", () => {
    const once = scrubSensitive("ssn 123-45-6789, routing 021000021, dob 4/12/1985");
    assert.equal(scrubSensitive(once), once);
    for (const text of ["My card is 4111 1111 1111 1111, phone 5595550142", "routing 021000021, phone 5595550142", "ssn 123-45-6789, unit 1234", `born 4/12/1985, closing 3/15/${new Date().getUTCFullYear()}`]) {
      const first = scrubSensitive(text);
      assert.ok(first.endsWith(text.split(", ")[1]), first);
      assert.equal(scrubSensitive(first), first);
    }
  });

  it("removes an account number said without the word number, and keeps balances and email addresses", () => {
    for (const text of ["my account is 0012345678", "account: 0012345678", "savings account 0012345678"]) assert.doesNotMatch(scrubSensitive(text), /0012345678/, text);
    for (const text of ["my checking account balance is 250000", "I have 250000 in my savings account", "email jane123456789@example.com please", "jane1234567890123@example.com"]) assert.equal(scrubSensitive(text), text);
  });

  it("never reads across its own marker", () => {
    for (const text of ["SSN 123-45-6789, down payment 5000", "DOB 4/12/1985, closing 3/15/2027", "ssn 123-45-6789 zip 93722"]) {
      const once = scrubSensitive(text);
      assert.ok(once.endsWith(text.split(" ").at(-1)!), once);
      assert.equal(scrubSensitive(once), once);
    }
  });

  it("stays fast on hostile input", () => {
    const started = Date.now();
    for (const text of ["1 ".repeat(5000), "ssn ".repeat(2500), "born ".repeat(2000), "account number ".repeat(700), "1-".repeat(5000)]) scrubSensitive(text);
    assert.ok(Date.now() - started < 1000, `${Date.now() - started}ms`);
  });
});
