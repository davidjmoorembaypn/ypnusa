import { randomUUID } from "node:crypto";
import os from "node:os";
import { canContact, hasConsent } from "@/lib/consent";
import { readDb } from "@/lib/db";
import { createPgClient, databaseSettings, type SqlClient } from "@/lib/persistence/sql-client";
import { isNumberStopped } from "@/lib/sms-stops";
import type { BorrowerLeadRecord, LoanOfficerRecord } from "@/lib/types";
import { appendAudit } from "./audit";
import { DISPATCH_TOKEN_SECONDS, dispatchSigningKey, payloadHashOf, signDispatchToken, verifyDispatchToken } from "./dispatch-token";
import { evaluateHardenedGate, type GateDecision, type GateInput, type TenantIdentity } from "./gate";
import { acquireLease, confirmSend, markSent, recordGateDecision, releaseByPerson, releaseLease, type AcquireResult, type LeaseKey } from "./leases";
import { computeLookupCandidates, pepperRingFromEnv, type PepperRing } from "./phone-hash";
import { POLICY_VERSION } from "./policy";
import { isSuppressed, recordStart, recordStop } from "./suppression";
import { whereabouts } from "./texting-hours";

/**
 * Connects the gate to the app. CEREBRO_GATE_MODE decides how far it goes:
 *
 *   off (default)  Nothing here runs. Texts are checked the way they always were.
 *   shadow         The database copy of consents and STOPs is kept, and every text is also judged
 *                  by the gate, but the gate's answer is only written down.
 *   enforce        The gate's answer counts, and a text goes out only under a lease. When the
 *                  database or a setting is missing, texts wait: nothing goes out unchecked.
 *
 * The data file's own STOP list (src/lib/sms-stops.ts) counts in every mode, "off" included.
 */
export type GateMode = "off" | "shadow" | "enforce";

export interface GateSettings {
  mode: GateMode;
  ring: PepperRing | null;
  campaignApproved: boolean;
  retention: boolean;
  /** Why something is not as asked for. Setting names only, never a value. */
  problems: string[];
}

export function resolveGateSettings(env: NodeJS.ProcessEnv = process.env): GateSettings {
  const problems: string[] = [];
  const raw = env.CEREBRO_GATE_MODE?.trim().toLowerCase() || "off";
  const mode: GateMode = raw === "shadow" || raw === "enforce" ? raw : "off";
  if (raw !== mode) problems.push("CEREBRO_GATE_MODE is not off, shadow or enforce: the gate is off.");
  let ring: PepperRing | null = null;
  if (mode !== "off") {
    try {
      ring = pepperRingFromEnv(env);
      if (!ring) problems.push("CEREBRO_PHONE_PEPPER_V1 is not set.");
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "A CEREBRO_PHONE_PEPPER setting is not usable.");
    }
    if (!env.DATABASE_URL?.trim()) problems.push("DATABASE_URL is not set.");
    try {
      dispatchSigningKey(env);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : "CEREBRO_DISPATCH_SIGNING_KEY is not usable.");
    }
  }
  return {
    mode, ring, problems,
    campaignApproved: env.CEREBRO_A2P_CAMPAIGN_STATUS?.trim().toLowerCase() === "approved",
    retention: env.CEREBRO_RETENTION?.trim().toLowerCase() === "on",
  };
}

export interface GateStatus {
  mode: GateMode;
  /** True when the settings are complete and the last database pass worked. */
  ready: boolean;
  campaignApproved: boolean;
  retention: boolean;
  policyVersion: string;
  lastSyncAt: string | null;
  /** Database passes or copies that failed since this process started. */
  failures: number;
}

const state = { lastSyncAt: null as string | null, lastPassOk: false, failures: 0 };

/** For /api/health: on/off, counts and times. Never a number, a name or a key. */
export function gateStatus(): GateStatus {
  const { mode, campaignApproved, retention, problems } = resolveGateSettings();
  return { mode, ready: mode !== "off" && problems.length === 0 && state.lastPassOk, campaignApproved, retention, policyVersion: POLICY_VERSION, lastSyncAt: state.lastSyncAt, failures: state.failures };
}

export function notePass(ok: boolean, at = new Date()): void {
  state.lastPassOk = ok;
  if (ok) state.lastSyncAt = at.toISOString();
  else state.failures += 1;
}

/** Codes only: a database error can quote a row. */
export function logGateProblem(what: string, error: unknown): void {
  const code = (error as { code?: unknown } | null)?.code;
  console.error(`[cerebro-gate] ${what}: ${typeof code === "string" ? code : error instanceof Error ? error.name : "unknown"}`);
}

let client: { address: string; opened: Promise<SqlClient> } | null = null;

/**
 * A small pool of its own, with short limits, so a slow database delays a text or a webhook by
 * seconds at most and never takes a connection from a payment. Opened on first use.
 */
export function gateDatabase(): Promise<SqlClient> {
  const settings = databaseSettings();
  if (!settings) return Promise.reject(new Error("DATABASE_URL is not set."));
  if (client?.address !== settings.connectionString) {
    const opened = createPgClient({ ...settings, poolSize: 3, connectTimeoutMs: 3_000, statementTimeoutMs: 5_000 });
    client = { address: settings.connectionString, opened };
    opened.catch(() => (client = null));
  }
  return client!.opened;
}

/** Tests only: closes the pool so the test process can end. */
export async function closeGateDatabase(): Promise<void> {
  const open = client;
  client = null;
  await (await open?.opened)?.close();
}

const KEYWORD_COPY_LIMIT_MS = 3_000;

/**
 * Copies a STOP or START reply to the database, in one transaction, right after the data file has
 * it. Never throws and never takes long: the webhook must answer Twilio either way, and Twilio does
 * not send a message again because of a server error. What fails here is copied by the five-minute
 * pass (sync.ts) from the data file.
 */
export async function copyKeywordToDatabase(input: { phone: string; keyword: "stop" | "start"; messageSid?: string }): Promise<"copied" | "off" | "failed"> {
  const { mode, ring } = resolveGateSettings();
  if (mode === "off") return "off";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!ring) throw new Error("no pepper");
    const work = (async () => {
      const record = input.keyword === "stop" ? recordStop : recordStart;
      const source = input.keyword === "stop" ? "sms_stop" : "sms_start";
      await record(await gateDatabase(), ring, { phone: input.phone, eventRef: `twilio:${input.messageSid || randomUUID()}`, source, actor: "webhook:twilio" });
    })();
    // A late failure after the limit is already counted: it must not become an unhandled rejection.
    work.catch(() => undefined);
    await Promise.race([work, new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("timeout")), KEYWORD_COPY_LIMIT_MS)))]);
    return "copied";
  } catch (error) {
    state.failures += 1;
    logGateProblem(`a ${input.keyword.toUpperCase()} was not copied, the next pass will`, error);
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}

export interface GuardedText {
  /** Unique per message: the Cerebro action's or the follow-up's id. */
  eventId: string;
  officer: LoanOfficerRecord;
  lead: BorrowerLeadRecord;
  to: string;
  body: string;
  /** When the officer approved this exact text, if they did. */
  approvedAt?: string;
}

/** What the texting provider said. `uncertain`: no answer came, so the text may or may not have gone. */
export type ProviderResult = { sent: true; messageId?: string } | { sent: false; reason: string; uncertain?: boolean };

export type GuardedResult =
  | { status: "sent"; messageId?: string }
  /** Can clear by itself. */
  | { status: "held"; reason: string; retryAt?: string }
  /** Needs the officer. */
  | { status: "person"; reason: string }
  /** The person may not be texted. */
  | { status: "stopped"; reason: string }
  | { status: "failed"; reason: string };

export const KEPT_PREFIX = "Kept by the safety check: ";

/**
 * The officer's license details: what they entered in their own profile (locked), against the copy
 * this message was written from. An officer with no profile is held to the record itself.
 */
function identities(officer: LoanOfficerRecord): GateInput["tenant"] {
  // The Equal Housing line can be worded two ways but not turned off (src/lib/compliance).
  const identity = ({ nmlsId, companyNmlsId }: Pick<LoanOfficerRecord, "nmlsId" | "companyNmlsId">): TenantIdentity => ({ nmlsId, companyNmlsId, equalHousing: true });
  const profile = readDb().agentOnboarding.find(({ userId }) => userId === officer.id)?.officerProfile;
  return { locked: identity(profile ?? officer), current: identity(officer) };
}

export function gateInputFor(text: GuardedText, settings: Pick<GateSettings, "campaignApproved">, isStopped: () => Promise<boolean>, now: Date): GateInput {
  const contact = canContact({ db: readDb(), borrowerLeadId: text.lead.id, channel: "sms", legacyConsent: text.lead.answers.contactConsent === true, zip: text.lead.answers.zip, now });
  const consent = hasConsent(contact) ? "granted" : !contact.allowed && contact.reason === "opted_out" ? "opted_out" : "none";
  return {
    eventId: text.eventId, tenantId: text.officer.id, channel: "sms", body: text.body, to: text.to, approvedByPerson: Boolean(text.approvedAt), tenant: identities(text.officer),
    sms: { isSuppressed: isStopped, consent, campaignApproved: settings.campaignApproved, ...whereabouts(text.lead.answers.zip) },
  };
}

async function judge(text: GuardedText, settings: GateSettings, now: Date): Promise<{ decision: GateDecision; candidates: string[] }> {
  const candidates = settings.ring ? computeLookupCandidates(settings.ring, text.to) : [];
  // Stopped when either list says so. Not knowing one of them is an error, which holds the text.
  const isStopped = async () => isNumberStopped(readDb(), text.to) || (await isSuppressed(await gateDatabase(), candidates));
  return { decision: await evaluateHardenedGate(gateInputFor(text, settings, isStopped, now), { now }), candidates };
}

/**
 * Sends one text to a borrower through the gate. `send` hands it to the texting provider and is
 * called at most once.
 */
export async function sendGuardedText(text: GuardedText, send: () => Promise<ProviderResult>, now = new Date()): Promise<GuardedResult> {
  if (isNumberStopped(readDb(), text.to)) return { status: "stopped", reason: "This number replied STOP." };
  const settings = resolveGateSettings();
  if (settings.mode === "enforce") return sendUnderLease(text, send, settings, now);
  if (settings.mode === "shadow") await noteShadowAnswer(text, settings, now);
  const result = await send();
  return result.sent ? { status: "sent", messageId: result.messageId } : { status: "failed", reason: result.reason };
}

/** Writes down what the gate would have done. Never delays a text by more than a few seconds, never stops it. */
async function noteShadowAnswer(text: GuardedText, settings: GateSettings, now: Date): Promise<void> {
  try {
    const { decision, candidates } = await judge(text, settings, now);
    if (decision.outcome === "ALLOWED") return;
    await appendAudit(await gateDatabase(), {
      event: "gate_shadow", actor: "cerebro:gate", tenantId: text.officer.id, eventRef: text.eventId, phoneHash: candidates[0], decision: decision.outcome,
      severity: decision.outcome === "QUARANTINED" ? decision.severity : null, policyVersion: decision.policyVersion, payloadHash: decision.payloadHash,
      metadata: { channel: "sms", reason: decision.reason },
    });
  } catch (error) {
    state.failures += 1;
    logGateProblem("a shadow check did not finish", error);
  }
}

const NOT_READY = "The texting safety check is not reachable, so the text waits.";

async function sendUnderLease(text: GuardedText, send: () => Promise<ProviderResult>, settings: GateSettings, now: Date): Promise<GuardedResult> {
  const { decision, candidates } = await judge(text, settings, now);
  if (settings.problems.length > 0 || candidates.length === 0) return { status: "held", reason: NOT_READY };
  const payloadHash = payloadHashOf("sms", text.to, text.body);
  const key: LeaseKey = { eventId: text.eventId, tenantId: text.officer.id, channel: "sms" };
  const request = { ...key, phoneCandidates: candidates, payloadHash, policyVersion: decision.policyVersion };

  if (decision.outcome !== "ALLOWED") {
    // The answer stands whether or not it could be written down.
    await gateDatabase().then((db) => recordGateDecision(db, request, decision)).catch((error) => logGateProblem("an answer was not recorded", error));
    if (decision.outcome === "HELD") return { status: "held", reason: decision.message, retryAt: decision.retryAt };
    if (decision.outcome === "BLOCKED") return { status: "stopped", reason: decision.message };
    return { status: "person", reason: `${KEPT_PREFIX}${decision.message}` };
  }

  const owner = `${os.hostname()}:${process.pid}:${randomUUID()}`;
  let db: SqlClient;
  let taken: AcquireResult;
  try {
    db = await gateDatabase();
    taken = await acquireLease(db, { ...request, owner });
    // The officer looked at it again after it was kept or stopped, and approved it as it is now.
    if (taken.status === "unavailable" && text.approvedAt && (await releaseByPerson(db, key, { userId: text.officer.id, payloadHash, approvedAt: new Date(text.approvedAt) }))) {
      taken = await acquireLease(db, { ...request, owner });
    }
  } catch (error) {
    logGateProblem("a lease could not be taken", error);
    return { status: "held", reason: NOT_READY };
  }
  if (taken.status === "stopped") return { status: "stopped", reason: "This number replied STOP." };
  if (taken.status === "unavailable") {
    // It went out before, but the app stopped before noting it.
    if (taken.leaseStatus === "SENT") return { status: "sent" };
    if (taken.leaseStatus === "IN_FLIGHT") return { status: "held", reason: "Another process is sending it." };
    return { status: "person", reason: `${KEPT_PREFIX}it was stopped earlier. Look at it and approve it again.` };
  }

  const { lease } = taken;
  const secret = dispatchSigningKey();
  const token = signDispatchToken(secret, { ...key, policyVersion: lease.policyVersion, payloadHash, attempt: lease.attempt, expiresAtUnix: Math.floor(Date.now() / 1000) + DISPATCH_TOKEN_SECONDS });
  try {
    const last = await confirmSend(db, lease, candidates);
    if (last === "stopped") return { status: "stopped", reason: "This number replied STOP." };
    // Worked out again from the message in hand, so nothing that changed it since can go out.
    const inHand = { ...key, policyVersion: POLICY_VERSION, payloadHash: payloadHashOf("sms", text.to, text.body), attempt: lease.attempt };
    if (last === "lost" || !verifyDispatchToken(secret, token, inHand)) {
      await releaseLease(db, lease, "PENDING", "not_confirmed");
      return { status: "held", reason: NOT_READY };
    }
  } catch (error) {
    logGateProblem("the last check did not finish", error);
    return { status: "held", reason: NOT_READY };
  }

  const result = await send();
  try {
    if (result.sent) {
      if (!(await markSent(db, lease, result.messageId))) console.error("[cerebro-gate] a text went out after its lease was taken over");
    } else await releaseLease(db, lease, result.uncertain ? "FAILED" : "PENDING", result.uncertain ? "provider_no_answer" : "provider_refused");
  } catch (error) {
    // The data file keeps the result, so the text is not sent again; the lease runs out by itself.
    logGateProblem("a result was not recorded", error);
  }
  if (result.sent) return { status: "sent", messageId: result.messageId };
  if (result.uncertain) return { status: "person", reason: "The texting service did not answer, so it may or may not have gone. Check before approving it again." };
  return { status: "failed", reason: result.reason };
}
