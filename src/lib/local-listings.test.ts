import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-local-listings-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

describe("free listings checklist", async () => {
  const listings = await import("./local-listings");
  const { readDb, writeDb, saveAgentOnboarding } = await import("./db");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  const { officerSlug } = await import("./officer-profile");

  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  beforeEach(() => {
    writeDb((db) => {
      db.localListings = [];
      db.agentOnboarding = [];
      db.revenueSubscriptions = [];
      db.accounts = [];
    });
  });

  it("lists 7 free sites, each with an https link and a unique id", () => {
    assert.equal(listings.LISTING_SITES.length, 7);
    const ids = new Set(listings.LISTING_SITES.map((site) => site.id));
    assert.equal(ids.size, 7);
    for (const site of listings.LISTING_SITES) {
      assert.match(site.url, /^https:\/\/[a-z0-9.-]+\//, `${site.id} has an https URL`);
    }
  });

  it("accepts a real street address and normalizes it", () => {
    const result = listings.validateListingsAddress({
      street: "  247 N  L St ",
      street2: "",
      city: "Dinuba",
      state: "ca",
      zip: "93618",
    });
    assert.deepEqual(result, { ok: true, address: { street: "247 N L St", city: "Dinuba", state: "CA", zip: "93618" } });
  });

  it("rejects a P.O. box, a bad state and a short ZIP code, naming the field", () => {
    const base = { street: "247 N L St", city: "Dinuba", state: "CA", zip: "93618" };
    const po = listings.validateListingsAddress({ ...base, street: "PO Box 123" });
    assert.equal(po.ok, false);
    assert.equal(!po.ok && po.field, "street");
    const poDots = listings.validateListingsAddress({ ...base, street: "P.O. Box 9" });
    assert.equal(!poDots.ok && poDots.field, "street");
    assert.equal(listings.validateListingsAddress({ ...base, state: "XX" }).ok, false);
    const zip = listings.validateListingsAddress({ ...base, zip: "936" });
    assert.equal(!zip.ok && zip.field, "zip");
    assert.equal(listings.validateListingsAddress({ ...base, street: "Main Street" }).ok, false, "needs a number");
    assert.equal(listings.validateListingsAddress({ ...base, city: "<script>" }).ok, false);
  });

  it("keeps only known site ids, once each, in checklist order", () => {
    assert.deepEqual(listings.normalizeDoneIds(["yelp", "google", "yelp", "myspace", 4]), ["google", "yelp"]);
    assert.deepEqual(listings.normalizeDoneIds("google"), []);
  });

  it("saves only the parts sent and keeps the rest", () => {
    listings.saveLocalListings("acct_1", {
      address: { street: "247 N L St", city: "Dinuba", state: "CA", zip: "93618" },
      hideAddress: true,
    });
    listings.saveLocalListings("acct_1", { done: ["google"] });
    const saved = listings.readLocalListings("acct_1")!;
    assert.equal(saved.address?.city, "Dinuba");
    assert.equal(saved.hideAddress, true);
    assert.deepEqual(saved.done, ["google"]);
    assert.equal(readDb().localListings.length, 1);
    assert.equal(listings.readLocalListings("acct_other"), null);
  });

  it("builds matching details with the NMLS line and no address until one is saved", () => {
    const profile = {
      fullName: "Jane Doe",
      nmlsId: "123456",
      phone: "5595120372",
      company: "Valley Home Loans",
      companyNmlsId: "7890",
      slug: officerSlug("Jane Doe", "acct_2"),
      updatedAt: new Date().toISOString(),
    };
    const noAddress = listings.listingDetailsFor({ profile, hideAddress: false });
    assert.deepEqual(
      noAddress.map((detail) => detail.id),
      ["name", "company", "google-name", "category", "phone", "description"],
    );
    assert.equal(noAddress.find((detail) => detail.id === "google-name")?.value, "Valley Home Loans: Jane Doe");
    const phone = noAddress.find((detail) => detail.id === "phone")!;
    assert.equal(phone.value, "(559) 512-0372");
    const description = noAddress.find((detail) => detail.id === "description")!.value;
    assert.match(description, /NMLS #123456/);
    assert.match(description, /Valley Home Loans, NMLS #7890/);
    assert.match(description, /Equal Housing Opportunity/);
    assert.doesNotMatch(description, /best|guarantee|lowest/i);

    const hidden = listings.listingDetailsFor({
      profile,
      address: { street: "1 Main St", city: "Fresno", state: "CA", zip: "93720" },
      hideAddress: true,
      website: "https://ypnus.com/lo/jane-doe-abc",
    });
    assert.equal(hidden.find((detail) => detail.id === "service-area")?.value, "Fresno, CA");
    assert.equal(hidden.find((detail) => detail.id === "website")?.value, "https://ypnus.com/lo/jane-doe-abc");
  });

  it("adds the same state license lines as the officer's other marketing", async () => {
    const { officerLicenseLines } = await import("./compliance/guardrails");
    const profile = {
      fullName: "Ana Ruiz",
      nmlsId: "222333",
      phone: "5595120372",
      licenses: [{ state: "CA", type: "ca_dre" as const, number: "01234567" }],
      equalHousing: "lender" as const,
      slug: officerSlug("Ana Ruiz", "acct_ca"),
      updatedAt: new Date().toISOString(),
    };
    const description = listings.listingDescription(profile);
    const expected = officerLicenseLines({ name: profile.fullName, nmlsId: profile.nmlsId, licenses: profile.licenses });
    assert.ok(expected.length > 1, "California adds its own lines");
    for (const line of expected) assert.ok(description.includes(line), `has "${line}"`);
    assert.match(description, /Ana Ruiz, NMLS #222333/);
    assert.match(description, /Equal Housing Lender/);
  });

  it("keeps the company NMLS ID when the company name is blank", () => {
    const description = listings.listingDescription({
      fullName: "Lee Park",
      nmlsId: "444555",
      phone: "5595120372",
      companyNmlsId: "9911",
      slug: officerSlug("Lee Park", "acct_co"),
      updatedAt: new Date().toISOString(),
    });
    assert.match(description, /Company NMLS #9911/);
    assert.equal(description.match(/#9911/g)?.length, 1, "printed once");
  });

  it("asks for a profile first: no details for an officer without name, NMLS ID and phone", () => {
    assert.equal(listings.listingDetailsForUser("acct_3", null), null);
    const record = draftOnboardingRecord("acct_3", "lo3@example.com");
    saveAgentOnboarding({
      ...record,
      officerProfile: {
        fullName: "Sam Lee",
        nmlsId: "55555",
        phone: "5595550123",
        slug: officerSlug("Sam Lee", "acct_3"),
        updatedAt: new Date().toISOString(),
      },
    });
    const details = listings.listingDetailsForUser("acct_3", null)!;
    assert.equal(details[0].value, "Sam Lee");
    assert.equal(details.some((detail) => detail.id === "website"), false, "no borrower page without a locked ZIP code");
  });

  it("remembers a site waiting for its code, and forgets it once that site is done", () => {
    const waiting = listings.saveLocalListings("acct_wait", { waiting: ["google", "myspace"] });
    assert.deepEqual(waiting.waiting, ["google"]);
    assert.deepEqual(listings.saveLocalListings("acct_wait", { hideAddress: true }).waiting, ["google"]);
    assert.deepEqual(listings.saveLocalListings("acct_wait", { done: ["google"] }).waiting, []);
  });
});
