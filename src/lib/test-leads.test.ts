import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSelfLead, isTestLead } from "./test-leads";

const lead = (name: string, email = "real@gmail.com") => ({ answers: { loanProgram: "FHA" as const, name, email } });

describe("test leads", () => {
  it("catches reserved domains and names marked as tests", () => {
    assert.equal(isTestLead(lead("Pat", "pat@example.com")), true);
    assert.equal(isTestLead(lead("Pat", "pat@lender.test")), true);
    assert.equal(isTestLead(lead("Taylor (claude test)")), true);
    assert.equal(isTestLead(lead("Test Borrower")), true);
    assert.equal(isTestLead(lead("test")), true);
  });

  it("leaves real borrowers alone", () => {
    assert.equal(isTestLead(lead("Taylor Borrower")), false);
    assert.equal(isTestLead(lead("Tess Ruiz")), false);
    assert.equal(isTestLead(lead("Testa Marino")), false);
  });
});

describe("an officer's own try-outs", () => {
  const officer = { name: "David Jonathan Moore", email: "support@ypnus.com" };
  it("matches the officer's own name or email", () => {
    assert.equal(isSelfLead(lead("David Moore", "someone@gmail.com"), officer), true);
    assert.equal(isSelfLead(lead("david moore, MBA", "x@gmail.com"), officer), true);
    assert.equal(isSelfLead(lead("Pat", "Support@ypnus.com"), officer), true);
  });
  it("leaves other borrowers alone", () => {
    assert.equal(isSelfLead(lead("David Morales"), officer), false);
    assert.equal(isSelfLead(lead("Dana Moore"), officer), false);
    assert.equal(isSelfLead(lead("David"), officer), false);
  });
});
