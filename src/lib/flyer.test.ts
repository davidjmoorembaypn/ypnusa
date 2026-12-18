import assert from "node:assert/strict";
import { describe, it } from "node:test";
import QRCode from "qrcode";
import { buildFlyer, flyerPartnerLine, flyerScanUrl, parseFlyerInput, qrDrawing } from "./flyer";
import type { PublicOfficerPage } from "./officer-profile";

const page: PublicOfficerPage = {
  userId: "acct_flyer",
  slug: "dana-lopez-1a2b3c4d",
  zips: ["93618"],
  profile: {
    fullName: "Dana Lopez",
    nmlsId: "445566",
    phone: "5595550100",
    company: "Valley Home Loans",
    companyNmlsId: "778899",
    slug: "dana-lopez-1a2b3c4d",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
};

describe("open house flyer", () => {
  it("keeps plain text and drops markup, symbols and over-long input", () => {
    const input = parseFlyerInput({
      address: '  123 <b>Main</b> St, "Dinuba"   CA 93618 $$ ',
      partner: ["Pat O'Neil & Co.", "ignored"],
      partnerCompany: "x".repeat(200),
      partnerLicense: "DRE #01234567",
    });
    assert.equal(input.address, "123 bMain/b St, Dinuba CA 93618");
    assert.equal(input.partnerName, "Pat O'Neil & Co.");
    assert.equal(input.partnerCompany?.length, 60);
    assert.equal(input.partnerLicense, "DRE #01234567");
  });

  it("ignores a brokerage or license with no agent named", () => {
    const input = parseFlyerInput({ partnerCompany: "Valley Realty", partnerLicense: "DRE #01234567" });
    assert.deepEqual(input, {});
    assert.equal(flyerPartnerLine(input), undefined);
  });

  it("sends a scan to the intake form tagged with the officer's own page", () => {
    const url = new URL(flyerScanUrl(page, "https://ypnus.com"));
    assert.equal(url.origin + url.pathname, "https://ypnus.com/embed/intake");
    assert.equal(url.searchParams.get("lo"), page.slug);
    assert.equal(url.searchParams.get("zip"), "93618");
    assert.match(url.searchParams.get("funnelSource")!, /^[A-Za-z0-9_-]{1,64}$/);
  });

  it("draws a square QR code as path data only", () => {
    const qr = qrDrawing(flyerScanUrl(page, "https://ypnus.com"));
    assert.ok(qr.size >= 21);
    assert.match(qr.path, /^(M\d+ \d+\.5h\d+)+$/);
    // Every row of a QR code has dark modules, and no run leaves the square.
    const rows = new Set([...qr.path.matchAll(/M(\d+) (\d+)\.5h(\d+)/g)].map((m) => {
      assert.ok(Number(m[1]) + Number(m[3]) <= qr.size);
      return m[2];
    }));
    assert.equal(rows.size, qr.size);
  });

  it("draws exactly the modules the QR library computed", () => {
    const text = flyerScanUrl(page, "https://ypnus.com");
    const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
    const drawn = new Set<string>();
    for (const m of qrDrawing(text).path.matchAll(/M(\d+) (\d+)\.5h(\d+)/g)) {
      for (let col = Number(m[1]); col < Number(m[1]) + Number(m[3]); col += 1) drawn.add(`${m[2]},${col}`);
    }
    let dark = 0;
    for (let row = 0; row < modules.size; row += 1) {
      for (let col = 0; col < modules.size; col += 1) {
        const isDark = modules.get(row, col) === 1;
        if (isDark) dark += 1;
        assert.equal(drawn.has(`${row},${col}`), isDark, `module ${row},${col}`);
      }
    }
    assert.equal(drawn.size, dark);
  });

  it("builds a flyer with the officer's disclosures and the agent line", () => {
    const flyer = buildFlyer(page, parseFlyerInput({ address: "123 Main St, Dinuba", partner: "Pat Lee", partnerCompany: "Valley Realty" }), "https://ypnus.com");
    assert.equal(flyer.ok, true);
    if (!flyer.ok) return;
    assert.equal(flyer.partnerLine, "Hosted by Pat Lee · Valley Realty");
    assert.ok(flyer.disclosures.includes("Dana Lopez, NMLS #445566"));
    assert.ok(flyer.disclosures.includes("Valley Home Loans, NMLS #778899"));
    assert.ok(flyer.disclosures.some((line) => /Equal Housing/.test(line)));
    assert.match(flyer.noQuoteLine, /not a rate quote/);
  });

  it("builds a plain flyer from a street address with no agent", () => {
    const flyer = buildFlyer(page, parseFlyerInput({ address: "4821 W Oak Ave, Visalia, CA 93277" }), "https://ypnus.com");
    assert.equal(flyer.ok, true);
  });

  it("refuses wording that breaks an advertising rule", () => {
    const flyer = buildFlyer(page, parseFlyerInput({ address: "Lowest rate guaranteed" }), "https://ypnus.com");
    assert.equal(flyer.ok, false);
    if (flyer.ok) return;
    assert.ok(flyer.problems.length > 0);
  });

  it("refuses to build without an NMLS ID", () => {
    const flyer = buildFlyer({ ...page, profile: { ...page.profile, nmlsId: "" } }, {}, "https://ypnus.com");
    assert.equal(flyer.ok, false);
  });
});
