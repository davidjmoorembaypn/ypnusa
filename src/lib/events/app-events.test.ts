import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import type { RevenueSubscriptionRecord } from "@/lib/types";
import {
  emitAppointmentBooked,
  emitCerebroPrompt,
  emitLeadCreated,
  emitLogin,
  emitPlanChange,
  emitStageChange,
  emitTerritoryViewed,
} from "./app-events";
import { emitEvent, eventRecordingOn, replaceEventPipelineForTests, type EmittedEvent, type EventPipeline } from "./pipeline";

/** Stands in for the running pipeline and keeps what the app emitted. */
const emitted: EmittedEvent[] = [];
const capture = { record: (event: EmittedEvent) => void emitted.push(event), status: () => ({ recording: true }) } as unknown as EventPipeline;

describe("the app's events", () => {
  beforeEach(() => {
    emitted.length = 0;
    replaceEventPipelineForTests(capture);
  });
  after(() => replaceEventPipelineForTests(null));

  const plan = (overrides: Partial<RevenueSubscriptionRecord> = {}): RevenueSubscriptionRecord => ({
    id: "sub_1",
    createdAt: "2026-11-01T00:00:00.000Z",
    startedAt: "2026-11-01T00:00:00.000Z",
    tier: "growth",
    status: "active",
    source: "stripe_webhook",
    ownerLoId: "lo_1",
    claimedZips: ["93618"],
    monthlyPriceCents: 29_900,
    ...overrides,
  });

  it("does nothing, and reports recording as off, when the pipeline is not running", () => {
    replaceEventPipelineForTests(null);
    assert.equal(eventRecordingOn(), false);
    emitLogin("lo_1");
    emitEvent({ type: "user.login", source: "web" });
    assert.deepEqual(emitted, []);
  });

  it("never throws into the app, even when the pipeline itself fails", () => {
    replaceEventPipelineForTests({
      record: () => {
        throw new Error("queue exploded");
      },
      status: () => ({ recording: true }),
    } as unknown as EventPipeline);
    assert.doesNotThrow(() => emitLogin("lo_1"));
    assert.doesNotThrow(() => emitLeadCreated({ id: "lead_1", loId: "lo_1" }));
  });

  it("a sign-in carries the officer's id, and a development sign-in (an email address as the id) is not recorded", () => {
    emitLogin("acct_42");
    emitLogin("dev_someone@example.com");
    emitLogin("");
    assert.deepEqual(emitted, [{ type: "user.login", source: "web", userId: "acct_42" }]);
  });

  it("a lead is recorded once per lead, with its officer, ZIP code and source, and nothing the borrower typed", () => {
    emitLeadCreated({ id: "lead_9", loId: "lo_1", zip: "93618", funnelSource: "ai_intake" });
    assert.deepEqual(emitted, [
      {
        idempotencyKey: "lead.created:lead_9",
        type: "lead.created",
        source: "intake",
        userId: "lo_1",
        entityType: "lead",
        entityId: "lead_9",
        territoryId: "93618",
        payload: { funnelSource: "ai_intake" },
      },
    ]);
    // A source that is not a plain label (free text, an address) and a ZIP code that is not five digits are left out.
    emitted.length = 0;
    emitLeadCreated({ id: "lead_10", loId: "lo_1", zip: "Fresno", funnelSource: "from jane@example.com" });
    assert.equal(emitted[0].territoryId, undefined);
    assert.deepEqual(emitted[0].payload, {});
  });

  it("a booking is recorded once per appointment", () => {
    emitAppointmentBooked({ id: "appt_3", loId: "lo_1", leadId: "lead_9" });
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].idempotencyKey, "lead.appointment.booked:appt_3");
    assert.equal(emitted[0].type, "lead.appointment.booked");
    assert.equal(emitted[0].userId, "lo_1");
    assert.deepEqual(emitted[0].payload, { leadId: "lead_9" });
  });

  it("every stage move is recorded, and reaching contacted, application or closed also counts once per lead", () => {
    const move = (from: string, to: string) => emitStageChange({ leadId: "lead_9", loId: "lo_1", from, to, zip: "93618", via: "officer" });
    move("new_lead", "contacted");
    move("contacted", "application");
    move("application", "processing");
    move("processing", "closed");
    move("closed", "closed");
    assert.deepEqual(
      emitted.map((event) => [event.type, event.idempotencyKey]),
      [
        ["loan.stage.changed", undefined],
        ["lead.contacted", "lead.contacted:lead_9"],
        ["loan.stage.changed", undefined],
        ["loan.application.completed", "loan.application.completed:lead_9"],
        ["loan.stage.changed", undefined],
        ["loan.stage.changed", undefined],
        ["loan.funded", "loan.funded:lead_9"],
      ],
    );
    assert.deepEqual(emitted[0].payload, { from: "new_lead", to: "contacted" });
    assert.ok(emitted.every((event) => event.userId === "lo_1" && event.territoryId === "93618" && event.source === "web"));

    emitted.length = 0;
    emitStageChange({ leadId: "lead_9", loId: "lo_1", from: "new_lead", to: "contacted", via: "crm" });
    assert.ok(emitted.every((event) => event.source === "crm_sync"));
  });

  it("a Cerebro message records who asked, never what was asked", () => {
    emitCerebroPrompt("lo_1");
    emitCerebroPrompt(undefined);
    assert.deepEqual(emitted, [{ type: "cerebro.prompt", source: "cerebro", userId: "lo_1" }]);
  });

  it("a ZIP code check records the ZIP code and whether it was open", () => {
    emitTerritoryViewed("93618", true);
    emitTerritoryViewed("9361", true);
    assert.deepEqual(emitted, [{ type: "territory.viewed", source: "web", territoryId: "93618", payload: { available: true } }]);
  });

  describe("plans", () => {
    const types = () => emitted.map((event) => event.type);

    it("a plan that becomes active is a start, with its monthly price, owner and ZIP code", () => {
      emitPlanChange(null, plan());
      assert.deepEqual(emitted, [
        {
          idempotencyKey: "subscription.started:sub_1",
          type: "subscription.started",
          source: "stripe_webhook",
          userId: "lo_1",
          entityType: "subscription",
          entityId: "sub_1",
          territoryId: "93618",
          amountCents: 29_900,
          payload: { tier: "growth" },
        },
      ]);
    });

    it("a trial is not revenue: starting or ending one is recorded under its own name", () => {
      emitPlanChange(null, plan({ status: "trialing", claimedZips: [], pendingZip: "93618" }));
      emitPlanChange("trialing", plan({ status: "cancelled" }));
      assert.deepEqual(types(), ["subscription.trial_started", "subscription.trial_cancelled"]);
      assert.equal(emitted[0].territoryId, "93618");
    });

    it("a trial's first payment is the start, and cancelling a paid plan is the cancellation", () => {
      emitPlanChange("trialing", plan());
      emitPlanChange("active", plan({ status: "cancelled" }));
      assert.deepEqual(types(), ["subscription.started", "subscription.cancelled"]);
      assert.equal(emitted[1].amountCents, 29_900);
      assert.equal(emitted[1].idempotencyKey, "subscription.cancelled:sub_1");
    });

    it("an event that leaves the status as it was records nothing", () => {
      emitPlanChange("active", plan());
      emitPlanChange("cancelled", plan({ status: "cancelled" }));
      emitPlanChange("trialing", plan({ status: "trialing" }));
      assert.deepEqual(emitted, []);
    });

    it("an add-on is recorded with its name", () => {
      emitPlanChange(null, plan({ addon: "extra_zip", monthlyPriceCents: 9_900 }));
      assert.deepEqual(emitted[0].payload, { tier: "growth", addon: "extra_zip" });
      assert.equal(emitted[0].amountCents, 9_900);
    });
  });
});
