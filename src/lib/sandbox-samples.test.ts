import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sampleOpenHouse, samplePastClients } from "./sandbox-samples";
import { officerFaq } from "./seo/officer-faq";

describe("homepage sandbox samples", () => {
  it("drafts a message only when there is a reason, and never shows an NMLS number", () => {
    const clients = samplePastClients();
    for (const client of clients) assert.equal(Boolean(client.body), client.reasons.length > 0, client.name);
    assert.ok(clients.some((client) => !client.body) && clients.some((client) => client.body));
    const text = JSON.stringify(clients.map((client) => client.body));
    assert.doesNotMatch(text, /NMLS (?:ID |#)?\d|0000000/);
    assert.doesNotMatch(text, /%|\$|\brate/i, "a check-in never mentions a rate or an amount");
    assert.match(text, /not a commitment to lend/i);
  });

  it("shows what the payment example is made of, never a rate or a payment", () => {
    const home = sampleOpenHouse();
    assert.ok(home.lines.includes("Principal and interest"));
    assert.doesNotMatch(home.lines.join(" "), /\d/);
    assert.match(home.qr.path, /^M/);
  });
});

describe("questions on a loan officer's page", () => {
  const profile = { fullName: "Lena Officer", nmlsId: "1234567", phone: "5595550199", slug: "lena", updatedAt: "" };
  it("says where they are licensed only when they told us", () => {
    const without = officerFaq({ profile, zips: ["93720"] } as never);
    assert.ok(!without.some((item) => /licensed/.test(item.q)));
    const listed = officerFaq({ profile: { ...profile, licenses: [{ state: "CA", type: "mlo" }] }, zips: ["93720", "93722"] } as never);
    assert.match(listed.find((item) => /licensed/.test(item.q))!.a, /lists licenses in: CA/);
    assert.match(listed[0].a, /ZIP codes 93720, 93722/);
    assert.match(listed.map((item) => item.a).join(" "), /never quotes rates or makes credit decisions/);
  });
  it("gives the NMLS ID only after the site owner checked it", () => {
    const answers = (nmlsCheckedAt?: string) => JSON.stringify(officerFaq({ profile: { ...profile, licenses: [{ state: "CA", type: "mlo" }] }, zips: ["93720"], nmlsCheckedAt } as never));
    assert.doesNotMatch(answers(), /1234567/);
    assert.match(answers("2026-12-31T00:00:00.000Z"), /NMLS #1234567/);
  });
});
