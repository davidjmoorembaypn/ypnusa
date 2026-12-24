import assert from "node:assert/strict";
import test from "node:test";
import { checkMarketingCompliance } from "./marketing-compliance";

const message = "Checking in.\n\nDana Reyes, NMLS #445566\nValley Home Loans, NMLS #778899";

test("a message with the officer's own and company NMLS numbers passes", () => {
  assert.deepEqual(checkMarketingCompliance({ fields: { message }, nmlsId: "445566", companyNmlsId: "778899" }), []);
});

test("an NMLS number that is not the officer's or their company's is refused", () => {
  assert.equal(checkMarketingCompliance({ fields: { message }, nmlsId: "445566", companyNmlsId: "111222" }).length, 1);
  assert.equal(checkMarketingCompliance({ fields: { message }, nmlsId: "445566" }).length, 1);
  assert.equal(checkMarketingCompliance({ fields: { message: "NMLS #445566" } }).length, 1);
});
