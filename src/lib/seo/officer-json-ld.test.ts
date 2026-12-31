import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { officerJsonLd } from "./officer-json-ld";

const input = {
  profile: { fullName: "Dana Reyes", nmlsId: "123456", phone: "5595550100", company: "Example Lending" },
  url: "https://ypnus.com/lo/dana-reyes-abc", zips: ["93618"],
};
const parts = (extra: object = {}) => officerJsonLd({ ...input, ...extra })["@graph"] as Array<Record<string, unknown>>;

describe("loan officer page data", () => {
  it("names the officer and their own practice, with the NMLS ID once it was checked, and never YPN USA as a lender", () => {
    const [person, service] = parts({ nmlsCheckedAt: "2026-12-31T18:00:00.000Z" });
    assert.equal(person["@type"], "Person");
    assert.equal(service["@type"], "FinancialService");
    for (const part of [person, service]) assert.deepEqual(part.identifier, { "@type": "PropertyValue", propertyID: "NMLS ID", value: "123456" });
    assert.equal(service.name, "Dana Reyes, Example Lending");
    assert.doesNotMatch(JSON.stringify(parts()), /YPN|MortgageBroker|BankOrCreditUnion/);
  });

  it("leaves out an NMLS ID nobody has checked", () => {
    for (const nmlsCheckedAt of [undefined, "", "soon"]) assert.doesNotMatch(JSON.stringify(parts({ nmlsCheckedAt })), /123456|NMLS/);
    const credential = parts({ nmlsCheckedAt: "2026-12-31T18:00:00.000Z" })[0].hasCredential as Record<string, unknown>;
    assert.equal(credential["@type"], "EducationalOccupationalCredential");
    assert.equal(credential.url, "https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/123456");
  });

  it("links only to profiles somebody confirmed", () => {
    assert.equal("sameAs" in parts()[0], false);
    const verifiedAt = "2026-12-01";
    const [person] = parts({ links: [
      { url: "https://www.linkedin.com/in/dana", verifiedAt }, { url: "https://www.linkedin.com/in/dana", verifiedAt },
      { url: "https://example.com/unchecked" }, { url: "http://example.com/insecure", verifiedAt }, { url: "javascript:alert(1)", verifiedAt }, { url: "https://example.com/x", verifiedAt: "soon" },
    ] });
    assert.deepEqual(person.sameAs, ["https://www.linkedin.com/in/dana"]);
  });

  it("shows no star rating without real, checked reviews asked of every client", () => {
    const good = { average: 4.8, count: 12, verifiedAt: "2026-12-01", gated: false };
    for (const reviews of [undefined, { ...good, gated: true }, { ...good, verifiedAt: undefined }, { ...good, count: 0 }, { ...good, average: 6 }, { ...good, average: Number.NaN }]) {
      assert.equal("aggregateRating" in parts({ reviews })[1], false, JSON.stringify(reviews));
    }
    assert.deepEqual(parts({ reviews: good })[1].aggregateRating, { "@type": "AggregateRating", ratingValue: 4.8, reviewCount: 12, bestRating: 5, worstRating: 1 });
  });
});
