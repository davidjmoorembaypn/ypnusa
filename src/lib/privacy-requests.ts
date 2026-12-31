import { latestConsent } from "./consent";
import { eraseDetail, markErased } from "./consent-vault";
import { readDb, writeDbDurably } from "./db";
import { erasedRefusal } from "./past-clients/refusals";
import type { ConsentRecord, DbShape, PastClientRecord } from "./types";

/**
 * Borrower privacy requests: find everything the site holds about one person, hand over a copy,
 * and erase it. The privacy policy (section 7) promises that a borrower can ask to know, copy or
 * delete their data; this is the tool the owner uses to answer such a request from /admin/privacy.
 *
 * A person is found by email (any case) and/or phone number (any format). Everything tied to a
 * matched lead id, intake session or chat goes with it. Loan officers, accounts, paid plans and
 * ZIP code locks are never touched: this is for borrowers only.
 *
 * Kept on purpose after an erase: the consent ledger's opt-out entries for the erased leads.
 * They hold no name, email or phone (only an internal lead id, a channel and a time), and they
 * are the record that the person asked not to be contacted. A refusal on a loan officer's
 * past-client list is kept as a keyed hash of the email and phone (past-clients/refusals.ts).
 */

export interface PrivacyLookup {
  email?: string;
  phone?: string;
}

/** The collections a borrower's data can sit in, in the order the admin page lists them. */
export const PRIVACY_COLLECTIONS = [
  "borrowerLeads",
  "sessions",
  "chatSessions",
  "crmLeads",
  "loAlerts",
  "followUps",
  "appointments",
  "cerebroActions",
  "crmDeliveries",
  "propertyEvaluations",
  "pastClients",
  "voiceCalls",
  "agentShares",
  "neighborhoodWatches",
  "analyticsEvents",
  "consents",
] as const;

export type PrivacyCollection = (typeof PRIVACY_COLLECTIONS)[number];

export interface PrivacyMatch {
  lookup: { email?: string; phoneKey?: string };
  leadIds: string[];
  /** Record ids per collection. */
  ids: Record<PrivacyCollection, string[]>;
  total: number;
}

export class PrivacyLookupError extends Error {
  readonly code = "PRIVACY_LOOKUP_INVALID";
}

function normalizeEmail(raw: string | undefined): string | undefined {
  const value = raw?.trim().toLowerCase();
  return value && value.includes("@") ? value : undefined;
}

/** The same rule STOP handling uses: 10-digit US numbers with or without a leading 1 match. */
export function privacyPhoneKey(raw: string | undefined): string | undefined {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length < 10) return undefined;
  if (digits.length === 11 && digits.startsWith("1")) return digits.slice(1);
  return digits;
}

function normalizedLookup(input: PrivacyLookup) {
  const email = normalizeEmail(input.email);
  const phoneKey = privacyPhoneKey(input.phone);
  if (!email && !phoneKey) {
    throw new PrivacyLookupError("Enter an email address or a phone number with at least 10 digits.");
  }
  return { email, phoneKey };
}

function emptyIds(): Record<PrivacyCollection, string[]> {
  return Object.fromEntries(PRIVACY_COLLECTIONS.map((name) => [name, [] as string[]])) as unknown as Record<
    PrivacyCollection,
    string[]
  >;
}

function payloadLeadId(payload: Record<string, unknown> | undefined): string | undefined {
  const value = payload?.borrowerLeadId ?? payload?.leadId;
  return typeof value === "string" ? value : undefined;
}

/** Everything held about one borrower. Pure: reads the snapshot it is given. */
export function findPrivacyMatch(db: DbShape, input: PrivacyLookup): PrivacyMatch {
  const lookup = normalizedLookup(input);
  const matches = (email?: string, phone?: string) =>
    Boolean(
      (lookup.email && normalizeEmail(email) === lookup.email) ||
        (lookup.phoneKey && privacyPhoneKey(phone) === lookup.phoneKey),
    );

  const leadIds = new Set<string>();
  const sessionIds = new Set<string>();
  const chatIds = new Set<string>();

  for (const lead of db.borrowerLeads) {
    if (matches(lead.answers?.email, lead.answers?.phone)) {
      leadIds.add(lead.id);
      if (lead.sessionId) sessionIds.add(lead.sessionId);
    }
  }
  for (const session of db.sessions) {
    if (matches(session.answers?.email, session.answers?.phone)) {
      sessionIds.add(session.id);
      if (session.borrowerLeadId) leadIds.add(session.borrowerLeadId);
    }
  }
  for (const chat of db.chatSessions) {
    if (chat.audience === "officer") continue;
    if (matches(chat.capturedFields?.email, chat.capturedFields?.phone)) {
      chatIds.add(chat.id);
      if (chat.borrowerLeadId) leadIds.add(chat.borrowerLeadId);
    }
  }
  // A caller who never became a lead is known only by the number they rang from: their call leads to the transcript.
  const voiceCalls = db.voiceCalls.filter((call) => lookup.phoneKey && privacyPhoneKey(call.phone) === lookup.phoneKey);
  for (const call of voiceCalls) {
    const chat = db.chatSessions.find((item) => item.id === call.sessionId && item.audience !== "officer");
    if (chat) chatIds.add(chat.id);
    if (call.borrowerLeadId) leadIds.add(call.borrowerLeadId);
    if (chat?.borrowerLeadId) leadIds.add(chat.borrowerLeadId);
  }
  // A second pass picks up sessions and chats that only carry the lead id.
  for (const lead of db.borrowerLeads) if (leadIds.has(lead.id) && lead.sessionId) sessionIds.add(lead.sessionId);
  for (const session of db.sessions) if (session.borrowerLeadId && leadIds.has(session.borrowerLeadId)) sessionIds.add(session.id);
  for (const chat of db.chatSessions) if (chat.borrowerLeadId && leadIds.has(chat.borrowerLeadId)) chatIds.add(chat.id);

  const ids = emptyIds();
  const byLead = <T extends { id: string; borrowerLeadId?: string }>(records: T[]) =>
    records.filter((record) => record.borrowerLeadId && leadIds.has(record.borrowerLeadId)).map((record) => record.id);

  ids.borrowerLeads = db.borrowerLeads.filter((lead) => leadIds.has(lead.id)).map((lead) => lead.id);
  ids.sessions = db.sessions.filter((session) => sessionIds.has(session.id)).map((session) => session.id);
  ids.chatSessions = db.chatSessions.filter((chat) => chatIds.has(chat.id)).map((chat) => chat.id);
  ids.crmLeads = byLead(db.crmLeads);
  ids.loAlerts = byLead(db.loAlerts);
  ids.followUps = db.followUps
    .filter(
      (followUp) =>
        leadIds.has(followUp.borrowerLeadId) ||
        (lookup.email && normalizeEmail(followUp.recipient) === lookup.email) ||
        (lookup.phoneKey && privacyPhoneKey(followUp.recipient) === lookup.phoneKey),
    )
    .map((followUp) => followUp.id);
  ids.appointments = byLead(db.appointments);
  ids.cerebroActions = byLead(db.cerebroActions);
  ids.crmDeliveries = byLead(db.crmDeliveries);
  ids.agentShares = byLead(db.agentShares);
  ids.propertyEvaluations = db.propertyEvaluations
    .filter((evaluation) => matches(evaluation.email, evaluation.phone))
    .map((evaluation) => evaluation.id);
  ids.neighborhoodWatches = db.neighborhoodWatches.filter((watch) => matches(watch.email)).map((watch) => watch.id);
  ids.pastClients = db.pastClients.filter((client) => matches(client.email, client.phone)).map((client) => client.id);
  ids.voiceCalls = db.voiceCalls
    .filter((call) => voiceCalls.includes(call) || (call.borrowerLeadId && leadIds.has(call.borrowerLeadId)) || (call.sessionId && chatIds.has(call.sessionId)))
    .map((call) => call.id);
  ids.analyticsEvents = db.analyticsEvents
    .filter((event) => {
      const leadId = payloadLeadId(event.payload);
      const sessionId = typeof event.payload?.sessionId === "string" ? event.payload.sessionId : undefined;
      return Boolean((leadId && leadIds.has(leadId)) || (sessionId && sessionIds.has(sessionId)));
    })
    .map((event) => event.id);
  ids.consents = byLead(db.consents);

  const total = PRIVACY_COLLECTIONS.reduce((sum, name) => sum + ids[name].length, 0);
  return { lookup, leadIds: [...leadIds], ids, total };
}

export function lookupPrivacyData(input: PrivacyLookup): PrivacyMatch {
  return findPrivacyMatch(readDb(), input);
}

/** A copy of every matched record, for a "right to know" or copy request. */
export function exportPrivacyData(input: PrivacyLookup, now = new Date()) {
  const db = readDb();
  const match = findPrivacyMatch(db, input);
  const records: Partial<Record<PrivacyCollection, unknown[]>> = {};
  for (const name of PRIVACY_COLLECTIONS) {
    const wanted = new Set(match.ids[name]);
    if (wanted.size === 0) continue;
    records[name] = (db[name] as Array<{ id: string }>).filter((record) => wanted.has(record.id));
  }
  return {
    generatedAt: now.toISOString(),
    service: "YPN USA (ypnus.com)",
    lookup: match.lookup,
    total: match.total,
    records,
    // What Cerebro's lead runs recorded about this borrower: the score and the reason they were picked.
    leadAgentPicks: db.leadAgentRuns.flatMap((run) => run.picks.filter((pick) => match.leadIds.includes(pick.leadId)).map((pick) => ({ ...pick, ranAt: run.createdAt }))),
  };
}

export interface PrivacyEraseResult {
  removed: Record<PrivacyCollection, number>;
  /** Consent opt-outs kept as the record of the request not to be contacted. */
  keptOptOuts: number;
  total: number;
}

/**
 * Erases everything matched for one borrower. The match is recomputed inside the write, so a
 * lead that arrived after the admin's search is erased too. Throws StoreNotDurableError when
 * the change could not be written to disk: the admin must then be told it did not finish.
 */
export function erasePrivacyData(input: PrivacyLookup): PrivacyEraseResult {
  normalizedLookup(input);
  const removed = Object.fromEntries(PRIVACY_COLLECTIONS.map((name) => [name, 0])) as Record<PrivacyCollection, number>;
  let keptOptOuts = 0;

  writeDbDurably((db) => {
    const match = findPrivacyMatch(db, input);
    const unsubscribed = match.leadIds.some((id) => latestConsent(db, id, "email")?.granted === false);
    for (const name of PRIVACY_COLLECTIONS) {
      const doomed = new Set(match.ids[name]);
      if (doomed.size === 0) continue;
      const list = db[name] as Array<{ id: string; granted?: boolean; textShown?: string }>;
      const keep: typeof list = [];
      for (const record of list) {
        if (!doomed.has(record.id)) {
          keep.push(record);
        } else if (name === "consents" && record.granted === false) {
          // Keep the opt-out, without the wording shown (which can quote the person).
          eraseDetail(record as unknown as ConsentRecord);
          keep.push(record);
          keptOptOuts += 1;
        } else if (name === "pastClients" && (unsubscribed || (record as unknown as PastClientRecord).doNotContactAt)) {
          // Only a keyed hash stays, so a new upload by the same loan officer doesn't undo the refusal.
          keep.push(erasedRefusal(record as unknown as PastClientRecord));
          removed[name] += 1;
          keptOptOuts += 1;
        } else {
          if (name === "consents") markErased(db, record as unknown as ConsentRecord);
          removed[name] += 1;
        }
      }
      (db as unknown as Record<string, unknown[]>)[name] = keep;
    }
    // Cerebro's lead runs (src/lib/lead-agent/run.ts) hold no name or contact detail, only the
    // lead id and the reason it was picked. Those go with the borrower.
    const erased = new Set(match.leadIds);
    for (const run of db.leadAgentRuns) run.picks = run.picks.filter((pick) => !erased.has(pick.leadId));
  });

  const total = PRIVACY_COLLECTIONS.reduce((sum, name) => sum + removed[name], 0);
  // No name, email or phone in the log: only that an erase ran and how much it removed.
  console.info(`[privacy] borrower data erased: ${total} records removed, ${keptOptOuts} opt-outs kept`);
  return { removed, keptOptOuts, total };
}
