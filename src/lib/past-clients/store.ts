import { housingMarketTrend } from "../ai/housing-market";
import { trackerOfficerIds, type TrackerViewer } from "../borrower-tracker";
import type { ComplianceOfficer } from "../compliance/guardrails";
import { canContact, hasConsent, latestConsent } from "../consent";
import { readAgentOnboarding, readDb, writeDbDurably } from "../db";
import { generateId } from "../id";
import { phoneKey } from "../phone-key";
import { isNumberStopped } from "../sms-stops";
import type { DbShape, PastClientRecord } from "../types";
import { pastClientDraft, type PastClientDraft } from "./drafts";
import { clientKey, MAX_PAST_CLIENTS, parsePastClients, type PastClientImport } from "./import";
import { flagLabel, flagWeight, pastClientFlags, type MarketAverage } from "./rules";

/**
 * One loan officer's past-client list: upload, review, mark, remove. Every read and write is scoped
 * to the signed-in account. Nothing here sends anything.
 */

/** A client contacted this recently moves out of the "worth a check-in" list. */
const CONTACTED_DAYS = 90;
/** An average older than this is not shown as today's. */
const AVERAGE_MAX_AGE_DAYS = 21;
const DAY = 86_400_000;

/** This week's public 30-year average, or null when it can't be verified. Never guessed. */
export async function currentAverage(now: Date = new Date()): Promise<MarketAverage | null> {
  const trend = await housingMarketTrend({ seriesId: "MORTGAGE30US" });
  if (!("latest" in trend) || !trend.latest) return null;
  return now.getTime() - Date.parse(trend.latest.date) <= AVERAGE_MAX_AGE_DAYS * DAY ? { ratePct: trend.latest.value, date: trend.latest.date } : null;
}

export type TextPermission = "ok" | "no_phone" | "no_consent" | "stopped" | "later";

export interface PastClientView {
  id: string;
  name: string;
  address?: string;
  email?: string;
  phone?: string;
  closeDate?: string;
  loanAmountUsd?: number;
  ratePct?: number;
  reasons: string[];
  contactedAt?: string;
  doNotContact: boolean;
  /** An email address is on file and nothing says to leave them alone. */
  emailOk: boolean;
  textPermission: TextPermission;
  draft?: PastClientDraft;
}

export interface PastClientList {
  worthACheckIn: PastClientView[];
  contacted: PastClientView[];
  doNotContact: PastClientView[];
  /** On the list with no reason to reach out today. */
  others: number;
  total: number;
  average: MarketAverage | null;
}

type OwnLeads = DbShape["borrowerLeads"];

function textPermission(db: DbShape, leads: OwnLeads, client: PastClientRecord, now: Date): TextPermission {
  const phone = phoneKey(client.phone);
  if (!phone) return "no_phone";
  if (isNumberStopped(db, phone)) return "stopped";
  const decisions = leads
    .filter((lead) => phoneKey(lead.answers.phone) === phone)
    .map((lead) => canContact({ db, borrowerLeadId: lead.id, channel: "sms", zip: lead.answers.zip, now }));
  if (decisions.some((decision) => !decision.allowed && decision.reason === "opted_out")) return "stopped";
  if (!decisions.some(hasConsent)) return "no_consent";
  return decisions.some((decision) => decision.allowed) ? "ok" : "later";
}

/** The same person may also be a lead who unsubscribed. That answer holds here too. */
function emailRefused(db: DbShape, leads: OwnLeads, email: string): boolean {
  return leads.some((lead) => lead.answers.email?.trim().toLowerCase() === email && latestConsent(db, lead.id, "email")?.granted === false);
}

export function officerFor(userId: string): ComplianceOfficer | null {
  const profile = readAgentOnboarding(userId)?.officerProfile;
  if (!profile?.fullName || !profile.nmlsId) return null;
  return { name: profile.fullName, nmlsId: profile.nmlsId, company: profile.company, companyNmlsId: profile.companyNmlsId, licenses: profile.licenses, equalHousing: profile.equalHousing };
}

export function pastClientList(viewer: TrackerViewer, average: MarketAverage | null, now: Date = new Date()): PastClientList {
  const db = readDb();
  const ids = trackerOfficerIds(viewer);
  const leads = db.borrowerLeads.filter((lead) => ids.has(lead.assignedLoId));
  const officer = officerFor(viewer.userId);
  const own = db.pastClients.filter((client) => client.ownerUserId === viewer.userId);

  // "Do not contact" is about the person: it holds on every row with the same phone or email.
  const marked = own.filter((client) => client.doNotContactAt);
  const refusedPhones = new Set(marked.flatMap((client) => client.phone ?? []));
  const refusedEmails = new Set(marked.flatMap((client) => client.email ?? []));

  const rows = own.map((client) => {
    const flags = pastClientFlags(client, average);
    const doNotContact = Boolean(client.doNotContactAt || (client.phone && refusedPhones.has(client.phone)) || (client.email && refusedEmails.has(client.email)));
    const texting = doNotContact ? "stopped" : textPermission(db, leads, client, now);
    const refused = client.email ? emailRefused(db, leads, client.email) : false;
    const view: PastClientView = {
      id: client.id,
      name: client.borrowerName,
      address: client.propertyAddress,
      email: client.email,
      phone: client.phone,
      closeDate: client.closeDate,
      loanAmountUsd: client.loanAmountUsd,
      ratePct: client.ratePct,
      reasons: flags.map(flagLabel),
      contactedAt: client.contactedAt,
      doNotContact: doNotContact || refused,
      emailOk: Boolean(client.email) && !doNotContact && !refused,
      textPermission: texting,
      ...(officer && flags.length > 0 && !doNotContact && !refused ? { draft: pastClientDraft(client, officer) } : {}),
    };
    return { view, weight: flagWeight(flags) };
  });
  rows.sort((a, b) => b.weight - a.weight || a.view.name.localeCompare(b.view.name));

  const recent = (view: PastClientView) => Boolean(view.contactedAt && now.getTime() - Date.parse(view.contactedAt) < CONTACTED_DAYS * DAY);
  const views = rows.map((row) => row.view);
  const open = views.filter((view) => !view.doNotContact && !recent(view));
  const worthACheckIn = open.filter((view) => view.reasons.length > 0);
  return {
    worthACheckIn,
    contacted: views.filter((view) => !view.doNotContact && recent(view)),
    doNotContact: views.filter((view) => view.doNotContact),
    others: open.length - worthACheckIn.length,
    total: own.length,
    average,
  };
}

export interface ImportOutcome extends Omit<PastClientImport, "clients"> {
  added: number;
  updated: number;
}

/** Adds the rows, and updates the ones already there. "Do not contact" and "contacted" marks are kept. */
export function importPastClients(userId: string, csv: string, now: Date = new Date()): ImportOutcome {
  const { clients, ...report } = parsePastClients(csv, now);
  const outcome: ImportOutcome = { ...report, added: 0, updated: 0 };
  if (clients.length === 0) return outcome;
  writeDbDurably((db) => {
    const own = db.pastClients.filter((client) => client.ownerUserId === userId);
    const byKey = new Map(own.map((client) => [clientKey(client), client]));
    // Someone who asked to be left alone stays that way when they come back under another address.
    const refused = own.filter((client) => client.doNotContactAt);
    let count = own.length;
    for (const input of clients) {
      const existing = byKey.get(clientKey(input));
      if (existing) {
        // A blank cell never wipes what is already there.
        for (const [field, value] of Object.entries(input)) if (value !== undefined) Object.assign(existing, { [field]: value });
        existing.importedAt = now.toISOString();
        outcome.updated += 1;
        continue;
      }
      if (count >= MAX_PAST_CLIENTS) {
        outcome.overLimit += 1;
        continue;
      }
      const stop = refused.find((client) => (input.email && client.email === input.email) || (input.phone && client.phone === input.phone));
      db.pastClients.push({ id: generateId("past"), ownerUserId: userId, importedAt: now.toISOString(), ...input, ...(stop ? { doNotContactAt: stop.doNotContactAt } : {}) });
      count += 1;
      outcome.added += 1;
    }
  });
  return outcome;
}

export type PastClientMark = "contacted" | "not_contacted" | "do_not_contact";

/** False when the client isn't on this account's list. */
export function markPastClient(userId: string, id: string, mark: PastClientMark, now: Date = new Date()): boolean {
  let found = false;
  writeDbDurably((db) => {
    const client = db.pastClients.find((item) => item.id === id && item.ownerUserId === userId);
    if (!client) return;
    found = true;
    if (mark === "contacted") client.contactedAt = now.toISOString();
    else if (mark === "not_contacted") delete client.contactedAt;
    else client.doNotContactAt = now.toISOString();
  });
  return found;
}

/** Removes the list. People marked "do not contact" stay, with only what is needed to recognise them next time. */
export function removePastClients(userId: string): number {
  let removed = 0;
  writeDbDurably((db) => {
    db.pastClients = db.pastClients.flatMap((client) => {
      if (client.ownerUserId !== userId) return [client];
      if (!client.doNotContactAt) {
        removed += 1;
        return [];
      }
      const { id, ownerUserId, importedAt, borrowerName, propertyAddress, email, phone, doNotContactAt } = client;
      return [{ id, ownerUserId, importedAt, borrowerName, propertyAddress, email, phone, doNotContactAt }];
    });
  });
  return removed;
}
