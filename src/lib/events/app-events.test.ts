import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import { getPricingTier } from "@/lib/pricing";
import { runSchemaMigrations } from "@/lib/persistence/schema";
import { createPgliteClient } from "@/lib/repositories/test-support";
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
import { EventPipeline, emitEvent, eventRecordingOn, replaceEventPipelineForTests, resolveEventSettings, type EmittedEvent } from "./pipeline";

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
    // So is a label with a long run of digits, which would otherwise get the whole event refused.
    emitLeadCreated({ id: "lead_11", loId: "lo_1", funnelSource: "campaign_20261129" });
    assert.deepEqual(emitted[1].payload, {});
  });

  it("a booking is recorded once per appointment, about its lead, with ids only in the id fields", () => {
    emitAppointmentBooked({ id: "appt_3", loId: "lo_1", leadId: "lead_9" });
    assert.deepEqual(emitted, [
      {
        idempotencyKey: "lead.appointment.booked:appt_3",
        type: "lead.appointment.booked",
        source: "calendar",
        userId: "lo_1",
        entityType: "lead",
        entityId: "lead_9",
        territoryId: undefined,
      },
    ]);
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
      emitPlanChange(null, plan(), "evt_1");
      assert.deepEqual(emitted, [
        {
          idempotencyKey: "subscription.started:sub_1:evt_1",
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
      emitPlanChange(null, plan({ status: "trialing", claimedZips: [], pendingZip: "93618" }), "evt_1");
      emitPlanChange("trialing", plan({ status: "cancelled" }), "evt_1");
      assert.deepEqual(types(), ["subscription.trial_started", "subscription.trial_cancelled"]);
      assert.equal(emitted[0].territoryId, "93618");
    });

    it("a plan first seen already cancelled was never a trial here: it records nothing", () => {
      emitPlanChange(null, plan({ status: "cancelled" }), "evt_1");
      assert.deepEqual(emitted, []);
    });

    it("a trial's first payment is the start, and cancelling a paid plan is the cancellation", () => {
      emitPlanChange("trialing", plan(), "evt_1");
      emitPlanChange("active", plan({ status: "cancelled" }), "evt_1");
      assert.deepEqual(types(), ["subscription.started", "subscription.cancelled"]);
      assert.equal(emitted[1].amountCents, 29_900);
      assert.equal(emitted[1].idempotencyKey, "subscription.cancelled:sub_1:evt_1");
    });

    it("a plan with no price of its own carries its tier's monthly price, as the revenue report does", () => {
      emitPlanChange(null, plan({ monthlyPriceCents: undefined, tier: "growth" }), "evt_1");
      emitPlanChange("active", plan({ monthlyPriceCents: undefined, tier: "growth", status: "cancelled" }), "evt_2");
      assert.equal(emitted[0].amountCents, getPricingTier("growth").priceMonthlyCents);
      assert.equal(emitted[1].amountCents, getPricingTier("growth").priceMonthlyCents);
      assert.ok((emitted[0].amountCents ?? 0) > 0);
    });

    it("a plan paused for non-payment and active again is two starts, each keyed by the event that caused it", () => {
      emitPlanChange(null, plan(), "evt_1");
      emitPlanChange("active", plan({ status: "cancelled" }), "evt_2");
      emitPlanChange("cancelled", plan(), "evt_3");
      // A retry of the same Stripe event carries the same key, so it is recorded once.
      emitPlanChange("cancelled", plan(), "evt_3");
      assert.deepEqual(
        emitted.map((event) => event.idempotencyKey),
        ["subscription.started:sub_1:evt_1", "subscription.cancelled:sub_1:evt_2", "subscription.started:sub_1:evt_3", "subscription.started:sub_1:evt_3"],
      );
    });

    it("an event that leaves the status as it was records nothing", () => {
      emitPlanChange("active", plan(), "evt_1");
      emitPlanChange("cancelled", plan({ status: "cancelled" }), "evt_1");
      emitPlanChange("trialing", plan({ status: "trialing" }), "evt_1");
      assert.deepEqual(emitted, []);
    });

    it("an add-on is recorded with its name", () => {
      emitPlanChange(null, plan({ addon: "extra_zip", monthlyPriceCents: 9_900 }), "evt_1");
      assert.deepEqual(emitted[0].payload, { tier: "growth", addon: "extra_zip" });
      assert.equal(emitted[0].amountCents, 9_900);
    });
  });
});

/**
 * Every app event, through the real recorder into a real database, with ids as the app
 * generates them. The stand-in above cannot show an event that `recordEvent` would refuse.
 */
describe("the app's events are all accepted by the recorder", () => {
  // generateId gives `<prefix>_<uuid>`. These are valid ids that happen to be mostly digits:
  // the personal-data screen must never take one for a phone or account number.
  const digits = (prefix: string, n: number) => `${prefix}_${String(n).repeat(8)}-1234-4234-8234-${String(n).repeat(12)}`;

  after(() => replaceEventPipelineForTests(null));

  it("records every kind of event, dropping none, when ids are long runs of digits", async () => {
    const client = await createPgliteClient();
    await runSchemaMigrations(client);
    const lines: string[] = [];
    const recorder = new EventPipeline({
      settings: resolveEventSettings({ DATABASE_URL: "postgres://example", YPN_EVENT_RECORDING: "on" } as unknown as NodeJS.ProcessEnv),
      connect: async () => ({ ...client, close: async () => undefined }),
      log: (line) => lines.push(line),
    });
    recorder.start();
    replaceEventPipelineForTests(recorder);

    const lo = digits("lo", 1);
    const lead = digits("lead", 2);
    emitLogin(digits("acct", 3));
    emitLeadCreated({ id: lead, loId: lo, zip: "93618", funnelSource: "ai_intake" });
    emitAppointmentBooked({ id: digits("appt", 4), loId: lo, leadId: lead, zip: "93618" });
    emitStageChange({ leadId: lead, loId: lo, from: "new_lead", to: "contacted", zip: "93618", via: "officer" });
    emitStageChange({ leadId: lead, loId: lo, from: "contacted", to: "application", via: "crm" });
    emitStageChange({ leadId: lead, loId: lo, from: "application", to: "closed", via: "officer" });
    emitCerebroPrompt(lo);
    emitTerritoryViewed("93618", false);
    const subscription: RevenueSubscriptionRecord = {
      id: digits("sub", 5),
      createdAt: "2026-11-01T00:00:00.000Z",
      startedAt: "2026-11-01T00:00:00.000Z",
      tier: "growth",
      status: "active",
      source: "stripe_webhook",
      ownerLoId: lo,
      claimedZips: ["93618"],
    };
    emitPlanChange(null, subscription, "evt_1Q2w3E4r5T6y7U8i");
    emitPlanChange("active", { ...subscription, status: "cancelled" }, "evt_9O0p1A2s3D4f5G6h");
    await recorder.flush();

    assert.deepEqual({ dropped: recorder.status().dropped, queued: recorder.status().queued }, { dropped: 0, queued: 0 });
    assert.deepEqual(lines.filter((line) => line.includes("refused")), []);
    const { rows } = await client.query<{ event_type: string; n: string }>("select event_type, count(*) as n from events group by event_type order by event_type");
    assert.deepEqual(
      rows.map((row) => [row.event_type, Number(row.n)]),
      [
        ["cerebro.prompt", 1],
        ["lead.appointment.booked", 1],
        ["lead.contacted", 1],
        ["lead.created", 1],
        ["loan.application.completed", 1],
        ["loan.funded", 1],
        ["loan.stage.changed", 3],
        ["subscription.cancelled", 1],
        ["subscription.started", 1],
        ["territory.viewed", 1],
        ["user.login", 1],
      ],
    );
    // The booking is tied to its lead through the id column, and both plan events carry the tier's price.
    const booking = await client.query<{ entity_id: string }>("select entity_id from events where event_type = 'lead.appointment.booked'");
    assert.equal(booking.rows[0].entity_id, lead);
    const revenue = await client.query<{ amount: string }>("select distinct amount_cents::text as amount from events where event_type like 'subscription.%'");
    assert.deepEqual(revenue.rows, [{ amount: String(getPricingTier("growth").priceMonthlyCents) }]);
    await recorder.stop();
    await client.close();
  });
});
