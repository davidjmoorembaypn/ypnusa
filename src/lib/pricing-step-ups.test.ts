import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planStepUps } from "./pricing";

describe("planStepUps", () => {
  it("lists what each public plan adds over the one below it", () => {
    const steps = planStepUps();
    assert.deepEqual(
      steps.map((step) => `${step.from.name}->${step.to.name}`),
      ["Free->Pro", "Pro->Growth", "Growth->Exclusive"],
    );
    const [toPro, toGrowth, toExclusive] = steps;
    assert.ok(toPro.adds.includes("Live lead delivery"));
    assert.ok(toPro.adds.includes("AI borrower intake assistant"));
    assert.ok(toPro.adds.some((line) => line.startsWith("Exclusive ZIP code")));
    assert.ok(toGrowth.adds.includes("Portable MLO website"));
    assert.ok(!toGrowth.adds.includes("Live lead delivery"), "nothing Pro already has is listed again");
    assert.ok(toExclusive.adds.includes("White-glove onboarding"));
    for (const step of steps) assert.ok(step.adds.length > 0, `${step.to.name} adds something`);
  });
});
