import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import type { SqlClient } from "@/lib/persistence/sql-client";
import type { CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";
import { freshDatabase, needsServer, newPepper } from "./test-support";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-cerebro-gate-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
const GATE_SETTINGS = ["CEREBRO_GATE_MODE", "CEREBRO_A2P_CAMPAIGN_STATUS", "CEREBRO_PHONE_PEPPER_V1", "CEREBRO_PHONE_PEPPER_V2", "CEREBRO_RETENTION", "CEREBRO_DISPATCH_SIGNING_KEY", "OUTREACH_WEBHOOK_URL"];
for (const name of GATE_SETTINGS) delete process.env[name];
process.env.TWILIO_ACCOUNT_SID = "ACtest";
process.env.TWILIO_AUTH_TOKEN = "test-token";
process.env.TWILIO_FROM_NUMBER = "+15595550000";

const DOWN = "postgres://nobody:nothing@127.0.0.1:1/none";
const noon = new Date("2026-12-21T20:00:00Z"); // A Monday, noon in California.
const FRESH = "2026-12-18T00:00:00Z";
/** The next noon in California after the real time: later than an approval made just now, and inside texting hours at whatever hour the tests run. */
function nextNoon(): Date {
  const at = new Date();
  if (at.getUTCHours() >= 20) at.setUTCDate(at.getUTCDate() + 1);
  at.setUTCHours(20, 0, 0, 0);
  return at;
}
/** The keys of this run, in the form the server settings hold them. */
const peppers = [newPepper(1), newPepper(2)].map(({ key }) => key.toString("base64"));

describe("texts through the gate, from the app", needsServer, async () => {
  const { appendBorrowerLead, readDb, saveCerebroAction, writeDb } = await import("@/lib/db");
  const { dispatchCerebroMessages } = await import("@/lib/cerebro-dispatch");
  const { decideQueuedAction } = await import("@/lib/cerebro-queue");
  const { processDueFollowUps } = await import("@/lib/automation");
  const { recordConsent } = await import("@/lib/consent");
  const { generateId } = await import("@/lib/id");
  const { closeGateDatabase, gateStatus, KEPT_PREFIX, resolveGateSettings } = await import("./live");
  const { recordGateDecision } = await import("./leases");
  const { computeLookupCandidates } = await import("./phone-hash");
  const { runUpkeep } = await import("./upkeep");
  const { runRetention, weeklyLoDigest } = await import("./reports");
  const { POST } = await import("@/app/api/webhooks/sms/route");

  let db: SqlClient;
  let address = "";
  let drop: () => Promise<void>;
  const realFetch = globalThis.fetch;
  /** Every text that reached "Twilio", and how it answers next. */
  let texts: Array<{ to: string; body: string }> = [];
  let answer: () => Response = () => Response.json({ sid: "SM_ok" }, { status: 201 });

  before(async () => {
    ({ db, address, drop } = await freshDatabase("live"));
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.match(String(input), /^https:\/\/api\.twilio\.com\//, "nothing but the texting provider is called");
      const form = new URLSearchParams(String(init?.body));
      texts.push({ to: form.get("To") ?? "", body: form.get("Body") ?? "" });
      return answer();
    }) as typeof fetch;
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await closeGateDatabase();
    await drop?.();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  beforeEach(() => {
    texts = [];
    answer = () => Response.json({ sid: "SM_ok" }, { status: 201 });
  });

  async function using(settings: { mode?: string; approved?: boolean; database?: string; v2?: boolean }) {
    for (const name of GATE_SETTINGS) delete process.env[name];
    process.env.DATABASE_URL = settings.database ?? address;
    if (settings.mode) process.env.CEREBRO_GATE_MODE = settings.mode;
    if (settings.approved !== false) process.env.CEREBRO_A2P_CAMPAIGN_STATUS = "approved";
    process.env.CEREBRO_PHONE_PEPPER_V1 = peppers[0];
    if (settings.v2) process.env.CEREBRO_PHONE_PEPPER_V2 = peppers[1];
    await closeGateDatabase();
  }
  let count = 0;
  function borrower() {
    count += 1;
    const phone = `+1559555${String(1000 + count)}`;
    const officer: LoanOfficerRecord = {
      ...readDb().loanOfficers[0], id: generateId("lo"), name: "Dana Reyes", email: `dana${count}@lender.test`, nmlsId: "123456", company: "Valley Home Loans",
      companyNmlsId: "654321", licenses: [{ state: "CA", type: "mlo" }], entitlementTier: "growth", entitlementStatus: "active",
    };
    writeDb((store) => void store.loanOfficers.push(officer));
    const leadId = generateId("lead");
    appendBorrowerLead({
      id: leadId, createdAt: FRESH, assignedLoId: officer.id, crmLeadId: "", qualification: { programScores: {}, leadQuality: "strong", urgency: "high", recommendedNextStep: "Call", rationale: [] },
      answers: { loanProgram: "CONVENTIONAL", name: "Sam Buyer", email: "sam@borrowermail.com", phone, zip: "93291", contactConsent: true },
    });
    recordConsent({ borrowerLeadId: leadId, channel: "sms", granted: true, source: "intake_form", textShown: "I agree to texts.", at: FRESH });
    return { phone, officer, leadId };
  }
  function queued(who: ReturnType<typeof borrower>, change: Partial<CerebroQueuedActionRecord> = {}) {
    const action: CerebroQueuedActionRecord = {
      id: generateId("act"), createdAt: FRESH, updatedAt: FRESH, loId: who.officer.id, borrowerLeadId: who.leadId, kind: "follow_up_draft", status: "awaiting_approval",
      channel: "text", body: "Hi Sam, do you have time for a quick call this week?", source: "follow_up_run", ...change,
    };
    saveCerebroAction(action);
    return action;
  }
  const stored = (id: string) => readDb().cerebroActions.find((item) => item.id === id)!;
  const lease = async (id: string) => (await db.query<{ status: string; reason: string | null; attempt: number; provider_message_id: string | null }>("select status, reason, attempt, provider_message_id from cerebro_dispatch_leases where event_id = $1", [id])).rows[0];
  const pass = (at = noon) => dispatchCerebroMessages(at, async () => ({ sent: true }));
  /** A text arriving from Twilio, signed the way Twilio signs it. */
  async function arrives(from: string, body: string, extra: Record<string, string> = {}) {
    const url = "https://ypnus.com/api/webhooks/sms";
    const params: Record<string, string> = { From: from, Body: body, MessageSid: `SM${crypto.randomBytes(8).toString("hex")}`, ...extra };
    const signed = url + Object.keys(params).sort().map((key) => key + params[key]).join("");
    const signature = crypto.createHmac("sha1", "test-token").update(signed, "utf8").digest("base64");
    return POST(new Request(url, { method: "POST", body: new URLSearchParams(params), headers: { "x-twilio-signature": signature } }));
  }
  const suppressed = async (phone: string) => {
    const { ring } = resolveGateSettings();
    return (await db.query("select pepper_version from sms_global_suppression where active and phone_hash = any($1::text[]) order by 1", [computeLookupCandidates(ring!, phone)])).rows.length;
  };
  const upkeep = (at = noon) => runUpkeep(db, resolveGateSettings(), { now: at });

  it("off: sends as before and leaves the database alone", async () => {
    await using({ mode: undefined, database: DOWN });
    const who = borrower();
    const action = queued(who);
    await pass();
    assert.deepEqual(texts.map(({ to }) => to), [who.phone]);
    assert.equal(stored(action.id).status, "sent");
    assert.equal(gateStatus().mode, "off");
  });

  it("off: a STOP from a number that was on no lead counts when that number turns up later", async () => {
    await using({ mode: undefined, database: DOWN });
    const phone = `+1559555${1000 + count + 1}`;
    assert.equal((await arrives(phone, "Stop.")).status, 200);
    const who = borrower();
    assert.equal(who.phone, phone);
    const action = queued(who, { status: "approved", approvedAt: noon.toISOString() });
    await pass();
    assert.deepEqual(texts, []);
    assert.match(stored(action.id).holdReason ?? "", /replied STOP/);
    // Their own START lifts it.
    await arrives(phone, "START");
    const again = queued(who);
    await pass();
    assert.equal(stored(again.id).status, "sent");
  });

  it("enforce: sends once, under a lease, with the provider's message id on record", async () => {
    await using({ mode: "enforce" });
    const action = queued(borrower());
    await pass();
    await pass();
    assert.equal(texts.length, 1);
    assert.match(texts[0].body, /Reply STOP to opt out/);
    assert.deepEqual(await lease(action.id), { status: "SENT", reason: null, attempt: 1, provider_message_id: "SM_ok" });
  });

  it("enforce: nothing goes out while the database is down, a setting is missing, or the campaign is not approved", async () => {
    const action = queued(borrower());
    await using({ mode: "enforce", database: DOWN });
    await pass();
    await using({ mode: "enforce" });
    delete process.env.CEREBRO_PHONE_PEPPER_V1;
    await pass();
    await using({ mode: "enforce", approved: false });
    await pass();
    assert.deepEqual(texts, []);
    assert.equal(stored(action.id).status, "held");
    assert.match(stored(action.id).holdReason ?? "", /carrier registration/);
    await using({ mode: "enforce" });
    await pass();
    assert.equal(texts.length, 1);
  });

  it("enforce: a clear refusal is tried again, no answer is not", async () => {
    await using({ mode: "enforce" });
    const refused = queued(borrower());
    answer = () => new Response("busy", { status: 429 });
    await pass();
    assert.equal((await lease(refused.id)).status, "PENDING");
    answer = () => Response.json({ sid: "SM_second" }, { status: 201 });
    await pass();
    assert.deepEqual(await lease(refused.id), { status: "SENT", reason: null, attempt: 2, provider_message_id: "SM_second" });

    texts = [];
    const who = borrower();
    const unanswered = queued(who);
    answer = () => { throw new TypeError("fetch failed"); };
    await pass();
    await pass();
    assert.equal(texts.length, 1, "it may have gone, so it is not sent again by itself");
    assert.equal(stored(unanswered.id).status, "awaiting_approval");
    assert.equal((await lease(unanswered.id)).status, "FAILED");
    // The officer checks and approves it again.
    answer = () => Response.json({ sid: "SM_third" }, { status: 201 });
    assert.equal(decideQueuedAction({ officer: who.officer, actionId: unanswered.id, decision: "approve" }).ok, true);
    await pass(nextNoon());
    assert.equal((await lease(unanswered.id)).status, "SENT");
  });

  it("enforce: a text that went out before a crash is marked sent, not sent again", async () => {
    await using({ mode: "enforce" });
    const action = queued(borrower());
    await pass();
    // As the file would be after a crash, once the ten-minute claim has passed.
    saveCerebroAction({ ...action, sendingAt: undefined });
    await pass();
    assert.equal(texts.length, 1);
    assert.equal(stored(action.id).status, "sent", stored(action.id).holdReason);
  });

  it("enforce: kept wording goes to the officer, comes back only when changed, and newer rules can release a P2", async () => {
    await using({ mode: "enforce" });
    const who = borrower();
    const pushy = queued(who, { body: "Hi Sam, wire the deposit to me this week." });
    await pass();
    assert.ok(stored(pushy.id).holdReason?.startsWith(KEPT_PREFIX));
    const approve = (editedBody?: string) => decideQueuedAction({ officer: who.officer, actionId: pushy.id, decision: "approve", editedBody });
    approve();
    await pass(nextNoon());
    assert.deepEqual(texts, [], "the same words stay kept");
    await new Promise((resolve) => setTimeout(resolve, 5));
    approve("Hi Sam, do you have ten minutes to talk this week?");
    await pass(noon);
    assert.equal(texts.length, 1);

    texts = [];
    const old = queued(borrower(), { holdReason: `${KEPT_PREFIX}an older rule` });
    const { ring } = resolveGateSettings();
    const phone = readDb().borrowerLeads.find(({ id }) => id === old.borrowerLeadId)!.answers.phone;
    await recordGateDecision(
      db,
      { eventId: old.id, tenantId: old.loId, channel: "sms", phoneCandidates: computeLookupCandidates(ring!, phone), payloadHash: "d".repeat(64), policyVersion: "older" },
      { outcome: "QUARANTINED", severity: "P2", reason: "wording", message: "x", findings: [], policyVersion: "older", payloadHash: "d".repeat(64) },
    );
    assert.equal((await upkeep()).released, 1);
    await pass();
    assert.equal(texts.length, 1);
    assert.equal(stored(old.id).status, "sent");
  });

  it("a STOP reaches both stores, withdraws the consent and cancels what waits, in one go", async () => {
    await using({ mode: "enforce", approved: false });
    const who = borrower();
    const waiting = queued(who);
    await pass();
    await upkeep();
    assert.equal((await lease(waiting.id)).status, "PENDING");
    assert.equal((await arrives(who.phone, "unsubscribe")).status, 200);
    assert.equal(await suppressed(who.phone), 1);
    assert.equal((await lease(waiting.id)).status, "CANCELLED");
    const { rows } = await db.query<{ revoked_source: string }>("select revoked_source from tcpa_consent_records where lead_id = $1", [who.leadId]);
    assert.deepEqual(rows, [{ revoked_source: "sms_stop" }]);
    // Opt-out words in other languages arrive as Twilio's own reading of the text.
    const other = borrower();
    await arrives(other.phone, "ARRET", { OptOutType: "STOP" });
    assert.equal(await suppressed(other.phone), 1);
  });

  it("a STOP while the database is down is answered, kept, and copied by the next pass", async () => {
    await using({ mode: "enforce", database: DOWN });
    const who = borrower();
    assert.equal((await arrives(who.phone, "STOP")).status, 200);
    await using({ mode: "enforce" });
    assert.equal(await suppressed(who.phone), 0);
    const action = queued(who, { status: "approved", approvedAt: noon.toISOString() });
    await pass();
    assert.deepEqual(texts, [], "the data file already stops it");
    assert.notEqual(stored(action.id).status, "sent");
    assert.ok((await upkeep()).synced.stops >= 1);
    assert.equal(await suppressed(who.phone), 1);
  });

  it("an unsigned STOP changes nothing", async () => {
    await using({ mode: "enforce" });
    const who = borrower();
    const response = await POST(new Request("https://ypnus.com/api/webhooks/sms", { method: "POST", body: new URLSearchParams({ From: who.phone, Body: "STOP" }) }));
    assert.equal(response.status, 403);
    assert.equal(await suppressed(who.phone), 0);
  });

  it("the copy can be repeated, follows START, and re-hashes everything when a pepper is added", async () => {
    await using({ mode: "shadow" });
    await upkeep();
    assert.deepEqual((await upkeep()).synced, { consents: 0, stops: 0, starts: 0 });
    const who = borrower();
    await arrives(who.phone, "STOP");
    assert.equal(await suppressed(who.phone), 1);

    await using({ mode: "shadow", v2: true });
    const { synced } = await upkeep();
    assert.ok(synced.stops >= 1 && synced.consents >= 1);
    assert.equal(await suppressed(who.phone), 2, "under both peppers now");
    const { rows } = await db.query("select 1 from tcpa_consent_records where pepper_version <> 2");
    assert.equal(rows.length, 0);
    assert.deepEqual((await upkeep()).synced, { consents: 0, stops: 0, starts: 0 });

    await arrives(who.phone, "START");
    assert.equal(await suppressed(who.phone), 0);
  });

  it("no phone number is in any of the tables", async () => {
    const { rows } = await db.query<{ everything: string }>(
      `select string_agg(t, ' ') as everything from (
         select to_jsonb(a)::text as t from cerebro_audit_log a union all select to_jsonb(l)::text from cerebro_dispatch_leases l
         union all select to_jsonb(c)::text from tcpa_consent_records c union all select to_jsonb(s)::text from sms_global_suppression s) x`,
    );
    assert.ok(rows[0].everything.length > 1000);
    assert.doesNotMatch(rows[0].everything, /559555\d{4}|Sam Buyer|borrowermail|quick call/);
  });

  it("shadow: writes down what it would have done and sends anyway, even with the database down", async () => {
    await using({ mode: "shadow", approved: false });
    const action = queued(borrower());
    await pass();
    assert.equal(texts.length, 1);
    assert.equal(stored(action.id).status, "sent");
    const { rows } = await db.query("select decision, metadata->>'reason' as reason from cerebro_audit_log where event = 'gate_shadow' and event_ref = $1", [action.id]);
    assert.deepEqual(rows, [{ decision: "HELD", reason: "sms_campaign_not_approved" }]);
    assert.equal(await lease(action.id), undefined);
    await using({ mode: "shadow", database: DOWN });
    queued(borrower());
    await pass();
    assert.equal(texts.length, 2);
  });

  it("the follow-up journey's texts go through the same gate", async () => {
    await using({ mode: "enforce", approved: false });
    const who = borrower();
    const id = generateId("fu");
    const at = new Date(noon.getTime() - 60 * 60_000).toISOString();
    writeDb((store) => void store.followUps.push({ id, borrowerLeadId: who.leadId, plan: "immediate_sms_ack", channel: "sms", recipient: who.phone, scheduledAt: at, status: "pending", bodySummary: "x", createdAt: at }));
    const job = () => readDb().followUps.find((item) => item.id === id)!;
    await processDueFollowUps({ borrowerLeadId: who.leadId, now: noon });
    assert.deepEqual([texts.length, job().status, job().attemptCount], [0, "pending", 0]);
    await using({ mode: "enforce" });
    writeDb((store) => void (store.followUps.find((item) => item.id === id)!.scheduledAt = at));
    await processDueFollowUps({ borrowerLeadId: who.leadId, now: noon });
    assert.deepEqual([texts.length, job().status, job().providerMessageId], [1, "sent", "SM_ok"]);
  });

  it("clean-up archives old consents, never a STOP, and the copy does not bring them back", async () => {
    await using({ mode: "enforce", v2: true });
    const before = await db.query<{ n: number }>("select count(*)::int as n from sms_global_suppression");
    const { rows } = await db.query<{ id: string }>("select id from tcpa_consent_records where revoked_at is not null limit 1");
    await db.query("update tcpa_consent_records set revoked_at = now() - interval '25 months', granted_at = now() - interval '26 months' where id = $1", [rows[0].id]);
    assert.deepEqual(await runRetention(db), { consentsArchived: 1, leasesRemoved: 0 });
    await upkeep();
    assert.equal((await db.query("select 1 from tcpa_consent_records where id = $1", [rows[0].id])).rows.length, 0);
    assert.equal((await db.query("select 1 from tcpa_consent_records_archive where id = $1", [rows[0].id])).rows.length, 1);
    assert.deepEqual((await db.query("select count(*)::int as n from sms_global_suppression")).rows, before.rows);
  });

  it("the weekly digest adds up per officer", async () => {
    const week = await weeklyLoDigest(db, new Date(Date.now() - 7 * 86_400_000), new Date(Date.now() + 60_000));
    const { rows } = await db.query<{ n: number }>("select count(*)::int as n from cerebro_dispatch_leases where status = 'SENT'");
    assert.equal(week.reduce((sum, { sent }) => sum + sent, 0), rows[0].n);
    assert.ok(week.some(({ topReason }) => topReason !== null));
  });
});
