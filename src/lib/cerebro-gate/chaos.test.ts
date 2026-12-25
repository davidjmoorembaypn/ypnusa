import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { SqlClient } from "@/lib/persistence/sql-client";
import { payloadHashOf } from "./dispatch-token";
import { evaluateHardenedGate, type GateDecision } from "./gate";
import { acquireLease, confirmSend, markSent, recordGateDecision, releaseByPerson, releaseLease, type LeaseKey, type LeaseRequest } from "./leases";
import { computeLookupCandidates, createPepperRing } from "./phone-hash";
import { replayQuarantinedBatch } from "./replay";
import { isSuppressed, recordStart, recordStop } from "./suppression";
import { freshDatabase, needsServer, newPepper, newRing } from "./test-support";

/**
 * The stress scenarios, on a real PostgreSQL server with many connections at once. The other two
 * of the seven need no database and are in gate.test.ts (a slow or failing AI checker) and
 * texting-hours.test.ts (clock changes and bad time zones).
 */
describe("under pressure (PostgreSQL server)", needsServer, () => {
  let db: SqlClient;
  let drop: () => Promise<void>;
  before(async () => ({ db, drop } = await freshDatabase("chaos", 25)));
  after(() => drop?.());

  const [v1, v2] = [newPepper(1), newPepper(2)];
  const ring = createPepperRing([v1, v2]);
  let count = 0;
  /** A new number and message each time, so the scenarios never touch each other's rows. */
  const message = (change: Partial<LeaseRequest> = {}) => {
    count += 1;
    const phone = `+1559${String(5_000_000 + count)}`;
    const request: LeaseRequest = {
      eventId: `act_${count}`, tenantId: "lo_1", channel: "sms", phoneCandidates: computeLookupCandidates(ring, phone),
      payloadHash: payloadHashOf("sms", phone, "Hi"), policyVersion: "old", owner: "server-a", ...change,
    };
    return { phone, request };
  };
  const row = async (key: LeaseKey) =>
    (await db.query<{ status: string; severity: string | null; attempt: number; reason: string | null; provider_message_id: string | null }>(
      "select status, severity, attempt, reason, provider_message_id from cerebro_dispatch_leases where tenant_id = $1 and event_id = $2 and channel = $3",
      [key.tenantId, key.eventId, key.channel],
    )).rows[0];
  const lines = async (ref: string) =>
    (await db.query<{ event: string; decision: string; actor: string }>("select event, decision, actor from cerebro_audit_log where event_ref = $1 order by id", [ref])).rows;
  const stop = (phone: string, eventRef: string, withRing = ring) => recordStop(db, withRing, { phone, eventRef, source: "sms_stop", actor: "webhook:twilio" });
  const quarantined = (severity: "P1" | "P2" | "P3", payloadHash: string): Exclude<GateDecision, { outcome: "ALLOWED" }> =>
    ({ outcome: "QUARANTINED", severity, reason: "wording", message: "x", findings: [], policyVersion: "old", payloadHash });

  it("1. fifty takers, one message: exactly one gets it", async () => {
    for (const channel of ["sms", "email"] as const) {
      const { request } = message({ channel });
      const results = await Promise.all(Array.from({ length: 50 }, (_, i) => acquireLease(db, { ...request, owner: `server-${i}` })));
      const winners = results.filter((result) => result.status === "acquired");
      assert.equal(winners.length, 1, channel);
      assert.equal(results.filter((result) => result.status === "unavailable" && result.leaseStatus === "IN_FLIGHT").length, 49);
      const sent = await Promise.all(winners.map((winner) => (winner.status === "acquired" ? markSent(db, winner.lease, "SM1") : false)));
      assert.deepEqual(sent, [true]);
      const late = await Promise.all(Array.from({ length: 50 }, () => acquireLease(db, request)));
      assert.ok(late.every((result) => result.status === "unavailable" && result.leaseStatus === "SENT"));
      assert.equal((await lines(request.eventId)).filter(({ event }) => event === "message_sent").length, 1);
    }
  });

  it("2. a lease that ran out can be taken over once, its old holder is refused, and a sent message stays sent", async () => {
    const { request } = message({ leaseSeconds: 0 });
    const first = await acquireLease(db, request);
    assert.ok(first.status === "acquired");
    const takers = await Promise.all(Array.from({ length: 20 }, (_, i) => acquireLease(db, { ...request, owner: `rescue-${i}`, leaseSeconds: 60 })));
    const second = takers.filter((result) => result.status === "acquired");
    assert.equal(second.length, 1);
    assert.ok(second[0].status === "acquired" && second[0].lease.reclaimed && second[0].lease.attempt === 2);

    // The first holder wakes up: it may neither send nor report.
    assert.equal(await confirmSend(db, first.lease, request.phoneCandidates), "lost");
    assert.equal(await releaseLease(db, first.lease, "PENDING", "late"), false);
    assert.equal(await markSent(db, first.lease, "SM_old"), false);
    assert.ok((await lines(request.eventId)).some(({ event }) => event === "message_sent_after_lease_lost"));

    assert.equal(await confirmSend(db, second[0].lease, request.phoneCandidates), "go");
    assert.equal(await markSent(db, second[0].lease, "SM_new"), true);
    assert.equal((await row(request)).provider_message_id, "SM_new");
    // Nothing moves a SENT row: not a taker, not the old holder, not a person, not a direct edit.
    assert.equal((await acquireLease(db, request)).status, "unavailable");
    assert.equal(await releaseLease(db, second[0].lease, "PENDING", "again"), false);
    assert.equal(await releaseByPerson(db, request, { userId: "u1", payloadHash: "0".repeat(64) }), false);
    await assert.rejects(db.query("update cerebro_dispatch_leases set lease_expires_at = now() where event_id = $1", [request.eventId]), (error: { code?: string }) => error.code === "23001");
    assert.equal((await row(request)).status, "SENT");
  });

  it("3. a STOP in the middle of a burst: nothing starts after it is recorded", async () => {
    for (let round = 0; round < 8; round += 1) {
      const { phone, request } = message();
      let stoppedAt = Number.POSITIVE_INFINITY;
      const goesAfterStop: string[] = [];
      let went = 0;
      const send = async (i: number) => {
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 40));
        const key = { ...request, eventId: `${request.eventId}_burst_${i}` };
        const startedAt = performance.now();
        const taken = await acquireLease(db, key);
        if (taken.status !== "acquired") return;
        const confirmStarted = performance.now();
        if ((await confirmSend(db, taken.lease, request.phoneCandidates)) !== "go") return;
        // The moment a text would really be handed to the provider.
        if (startedAt > stoppedAt || confirmStarted > stoppedAt) goesAfterStop.push(key.eventId);
        went += 1;
        await markSent(db, taken.lease);
      };
      const stopping = new Promise((resolve) => setTimeout(resolve, 15)).then(async () => {
        assert.equal((await stop(phone, `twilio:SM_race_${round}`)).status, "stopped");
        stoppedAt = performance.now();
      });
      await Promise.all([stopping, ...Array.from({ length: 40 }, (_, i) => send(i))]);
      assert.deepEqual(goesAfterStop, []);
      const { rows } = await db.query<{ status: string; n: string }>("select status, count(*) as n from cerebro_dispatch_leases where event_id like $1 group by 1", [`${request.eventId}\\_burst\\_%`]);
      const by = Object.fromEntries(rows.map(({ status, n }) => [status, Number(n)]));
      assert.equal(by.SENT ?? 0, went);
      assert.equal((by.SENT ?? 0) + (by.BLOCKED ?? 0) + (by.CANCELLED ?? 0), 40, JSON.stringify(by));
      // And nothing sends to that number again.
      assert.equal((await acquireLease(db, { ...request, eventId: `${request.eventId}_later` })).status, "stopped");
    }
  });

  it("3b. the same STOP delivered twenty times at once counts once, and withdraws and cancels everything", async () => {
    const { phone, request } = message();
    await recordGateDecision(db, request, { outcome: "HELD", reason: "quiet_hours", message: "x", policyVersion: "old", payloadHash: request.payloadHash });
    const [hash] = request.phoneCandidates!;
    for (const id of ["a", "b"]) {
      await db.query(
        `insert into tcpa_consent_records (id, tenant_id, subject, channel, phone_hash, pepper_version, source, granted_at) values ($1, 'lo_1', 'borrower', 'sms', $2, 2, 'intake_form', now())`,
        [`${request.eventId}_${id}`, hash],
      );
    }
    const results = await Promise.all(Array.from({ length: 20 }, () => stop(phone, "twilio:SM_same")));
    assert.deepEqual(results.filter(({ status }) => status === "stopped"), [{ status: "stopped", consentsRevoked: 2, leasesCancelled: 1 }]);
    assert.equal(results.filter(({ status }) => status === "duplicate").length, 19);
    assert.equal((await row(request)).status, "CANCELLED");
    assert.equal((await lines("twilio:SM_same")).length, 1);
    assert.equal((await db.query("select 1 from sms_global_suppression where phone_hash = $1 and stop_count = 1", [hash])).rows.length, 1);
  });

  it("3c. a STOP that fails half way leaves nothing behind", async () => {
    const { phone, request } = message();
    await recordGateDecision(db, request, { outcome: "HELD", reason: "quiet_hours", message: "x", policyVersion: "old", payloadHash: request.payloadHash });
    // An actor the audit log refuses makes the LAST statement of the transaction fail.
    await assert.rejects(recordStop(db, ring, { phone, eventRef: "twilio:SM_half", source: "sms_stop", actor: "nobody" as never }));
    assert.equal(await isSuppressed(db, request.phoneCandidates!), false);
    assert.equal((await row(request)).status, "PENDING");
    assert.deepEqual(await lines("twilio:SM_half"), []);
  });

  it("4. a STOP stored under the old pepper still counts after a new one is added, and START lifts both", async () => {
    const { phone, request } = message();
    const onlyV1 = createPepperRing([v1]);
    await stop(phone, "twilio:SM_v1", onlyV1);
    assert.equal(await isSuppressed(db, computeLookupCandidates(ring, phone)), true);
    assert.equal((await acquireLease(db, request)).status, "stopped");
    // A second STOP is stored under the new pepper, beside the first.
    await stop(phone, "twilio:SM_v2");
    const versions = await db.query<{ pepper_version: number }>("select pepper_version from sms_global_suppression where phone_hash = any($1::text[]) order by 1", [request.phoneCandidates]);
    assert.deepEqual(versions.rows.map(({ pepper_version }) => pepper_version), [1, 2]);
    assert.equal((await recordStart(db, ring, { phone, eventRef: "twilio:SM_start", source: "sms_start", actor: "webhook:twilio" })).status, "lifted");
    assert.equal(await isSuppressed(db, request.phoneCandidates!), false);
    // Losing the old pepper would lose the old STOP: the reason it must be kept.
    const other = message();
    await stop(other.phone, "twilio:SM_v1_only", onlyV1);
    assert.equal(await isSuppressed(db, computeLookupCandidates(createPepperRing([v2]), other.phone)), false);
    assert.equal(await isSuppressed(db, computeLookupCandidates(newRing(), other.phone)), false);
    await assert.rejects(isSuppressed(db, []));
  });

  it("5. a checker that never answers ends as a P1 on file, which nothing sends", async () => {
    const { request } = message();
    const identity = { nmlsId: "123456", equalHousing: true };
    const { CEREBRO_POLICY } = await import("./policy");
    const decision = await evaluateHardenedGate(
      {
        eventId: request.eventId, tenantId: request.tenantId, channel: "sms", body: "Hi Sam", tenant: { locked: identity, current: identity },
        sms: { isSuppressed: () => isSuppressed(db, request.phoneCandidates!), consent: "granted", campaignApproved: true, timeZones: ["America/Los_Angeles"], state: "CA" },
      },
      { now: new Date("2026-06-10T19:00:00Z"), classifier: () => new Promise(() => undefined), policy: { ...CEREBRO_POLICY, classifier: { timeoutMs: 20, required: false } } as never },
    );
    assert.ok(decision.outcome === "QUARANTINED" && decision.severity === "P1" && decision.reason === "classifier_unavailable");
    await recordGateDecision(db, { ...request, payloadHash: decision.payloadHash }, decision);
    assert.equal((await row(request)).severity, "P1");
    assert.deepEqual(await acquireLease(db, request), { status: "unavailable", leaseStatus: "QUARANTINED" });
  });

  it("7. new rules look again at P2 and P3 only, never twice, and never at a P1", async () => {
    await db.exec("update cerebro_dispatch_leases set status = 'CANCELLED', severity = null, finished_at = now() where status = 'QUARANTINED'");
    const held = { P1: [] as LeaseKey[], P2: [] as LeaseKey[], P3: [] as LeaseKey[] };
    for (const severity of ["P1", "P2", "P3"] as const) {
      for (let i = 0; i < 20; i += 1) {
        const { request } = message();
        await recordGateDecision(db, request, quarantined(severity, request.payloadHash));
        held[severity].push(request);
      }
    }
    const seen: string[] = [];
    const allow = async (key: LeaseKey): Promise<GateDecision> => {
      seen.push(key.eventId);
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { outcome: "ALLOWED", policyVersion: "new", payloadHash: "a".repeat(64) };
    };
    // Eight workers, small batches, all at once and until nothing is left.
    const work = async () => {
      for (;;) {
        const { examined } = await replayQuarantinedBatch(db, { evaluate: allow, policyVersion: "new", limit: 5 });
        if (examined === 0) return;
      }
    };
    await Promise.all(Array.from({ length: 8 }, work));
    assert.equal(seen.length, 40);
    assert.equal(new Set(seen).size, 40, "no message was looked at twice");
    for (const key of [...held.P2, ...held.P3]) assert.equal((await row(key)).status, "PENDING");
    for (const key of held.P1) {
      assert.ok(!seen.includes(key.eventId));
      assert.deepEqual({ ...(await row(key)), reason: null }, { status: "QUARANTINED", severity: "P1", attempt: 0, reason: null, provider_message_id: null });
      assert.equal((await lines(key.eventId)).length, 1, "only the line that held it");
    }
    // Only a person with new words gets one out, and that is on record under their name.
    const [kept] = held.P1 as LeaseRequest[];
    assert.equal(await releaseByPerson(db, kept, { userId: "u1", payloadHash: kept.payloadHash }), false, "same words");
    assert.equal(await releaseByPerson(db, kept, { userId: "u1", payloadHash: "b".repeat(64) }), true);
    assert.deepEqual((await lines(kept.eventId)).at(-1), { event: "released_by_person", decision: "PENDING", actor: "user:u1" });
  });

  it("7b. each answer of the new rules lands where it should", async () => {
    const outcomes: Array<[GateDecision | null | Error, string, string | null]> = [
      [{ ...quarantined("P1", "c".repeat(64)), policyVersion: "newer" }, "QUARANTINED", "P1"],
      [{ outcome: "BLOCKED", reason: "sms_stopped", message: "x", policyVersion: "newer", payloadHash: "c".repeat(64) }, "BLOCKED", null],
      [{ outcome: "HELD", reason: "quiet_hours", message: "x", policyVersion: "newer", payloadHash: "c".repeat(64) }, "QUARANTINED", "P2"],
      [null, "CANCELLED", null],
      [new Error("lookup failed"), "QUARANTINED", "P2"],
    ];
    const keys = await Promise.all(outcomes.map(async () => {
      const { request } = message();
      await recordGateDecision(db, request, quarantined("P2", request.payloadHash));
      return request as LeaseKey;
    }));
    const result = await replayQuarantinedBatch(db, {
      policyVersion: "newer",
      evaluate: async (key) => {
        const [answer] = outcomes[keys.findIndex(({ eventId }) => eventId === key.eventId)];
        if (answer instanceof Error) throw answer;
        return answer;
      },
    });
    assert.deepEqual(result, { examined: 5, released: [], stillHeld: 1, blocked: 1, cancelled: 1, undecided: 2 });
    for (const [i, [, status, severity]] of outcomes.entries()) {
      const now = await row(keys[i]);
      assert.deepEqual([now.status, now.severity], [status, severity], String(i));
    }
  });

  it("writes one audit line per changed answer, not one per look", async () => {
    const { request } = message();
    const night = { outcome: "HELD", reason: "quiet_hours", message: "x", policyVersion: "old", payloadHash: request.payloadHash } as const;
    assert.deepEqual([await recordGateDecision(db, request, night), await recordGateDecision(db, request, night)], [{ changed: true }, { changed: false }]);
    await recordGateDecision(db, request, quarantined("P2", request.payloadHash));
    assert.deepEqual(await recordGateDecision(db, request, night), { changed: false }, "a kept message does not become a waiting one");
    await recordGateDecision(db, request, quarantined("P1", request.payloadHash));
    assert.deepEqual(await recordGateDecision(db, request, quarantined("P3", request.payloadHash)), { changed: false }, "a P1 stays a P1");
    assert.deepEqual((await lines(request.eventId)).map(({ decision }) => decision), ["HELD", "QUARANTINED", "QUARANTINED"]);
  });
});
