import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FounderDisclosure } from "@/components/founder-disclosure";
import { borrowerFacingOfficer, houseOfficerRecord } from "./crm";
import { FOUNDER_LICENSE, FOUNDER_LICENSE_NUMBERS, FOUNDER_NMLS_SUFFIX, founderLicense } from "./founder-license";
import { authorReviewerGraphJsonLd, founderLicenseCredentials, founderPersonJsonLd } from "./seo/founder-credentials";

/** Numbers taken off the site in Dec 2026. In two parts so this file does not contain them. */
const RETIRED = [["787", "257"], ["0185", "2847"]].map((parts) => parts.join(""));
/** The only file allowed to hold one of them, once David has verified it. */
const ONE_PLACE = "src/lib/founder-license.ts";
const SAMPLE = founderLicense({ nmlsId: "1234567", caDre: "01234567" });

describe("the founder's own license numbers", () => {
  it("are typed nowhere in the repo except the one license file", () => {
    const root = process.cwd();
    const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\0").filter(Boolean);
    assert.ok(files.length > 500, "expected the repo's tracked files");
    const hits: string[] = [];
    for (const file of files) {
      if (file === ONE_PLACE || /\.(png|jpe?g|webp|gif|ico|mp4|woff2?|zip|pdf|gz)$/i.test(file)) continue;
      const full = path.join(root, file);
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
      const text = fs.readFileSync(full, "utf8");
      for (const number of RETIRED) if (text.includes(number)) hits.push(`${file}: ${number}`);
    }
    assert.deepEqual(hits, []);
  });

  it("show in the disclosure line only once the license file has them", () => {
    const none = founderLicense({ nmlsId: "", caDre: "" });
    assert.equal(
      renderToStaticMarkup(createElement(FounderDisclosure, { license: none })),
      "David Jonathan Moore, MBA · Equal Housing Opportunity",
    );
    const withNumbers = renderToStaticMarkup(createElement(FounderDisclosure, { license: SAMPLE }));
    assert.match(withNumbers, /^David Jonathan Moore, MBA · <a href="https:\/\/www\.nmlsconsumeraccess\.org\/[^"]+\/1234567"/);
    assert.match(withNumbers, /NMLS #1234567 · California DRE #01234567<\/a> · Equal Housing Opportunity$/);
  });

  it("add a license to the structured data only once there is a verified number", () => {
    assert.deepEqual(founderLicenseCredentials(founderLicense({ nmlsId: "", caDre: "" })), []);
    assert.equal(founderLicenseCredentials(SAMPLE)[0].identifier, "1234567");
    if (FOUNDER_LICENSE_NUMBERS.nmlsId) return;
    assert.equal(FOUNDER_NMLS_SUFFIX, "");
    const jsonLd = JSON.stringify([
      founderPersonJsonLd(),
      authorReviewerGraphJsonLd({ url: "https://ypnus.com/pricing", name: "Pricing" }),
    ]);
    assert.doesNotMatch(jsonLd, /nmls|"license"/i);
    assert.match(jsonLd, /Master of Business Administration/);
  });

  it("replace whatever the stored house officer record says, and leave subscribers alone", () => {
    const stored = { ...houseOfficerRecord(), nmlsId: "7654321", licenses: [{ state: "CA", type: "ca_dre" as const, number: "07654321" }] };
    const house = borrowerFacingOfficer(stored);
    assert.equal(house.nmlsId, FOUNDER_LICENSE.nmlsId);
    assert.equal(house.licenses?.[0].number, FOUNDER_LICENSE.caDre);
    assert.equal(house.licenses?.[0].state, "CA");

    const subscriber = { ...stored, id: "lo_subscriber", name: "Jane Doe" };
    assert.deepEqual(borrowerFacingOfficer(subscriber), subscriber);
  });
});
