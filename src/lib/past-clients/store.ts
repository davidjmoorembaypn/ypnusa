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
import { estimateHomeValue, priceIndexesFor, type HomeValueEstimate, type PriceIndexes } from "./home-values";
import { clientKey, identity, MAX_PAST_CLIENTS, parsePastClients, type PastClientImport } from "./import";
import { refusalKeys } from "./refusals";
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

/** Area home prices for this account's clients. Empty when none can be read: the page then goes by the file alone. */
export async function pricesFor(userId: string): Promise<PriceIndexes> {
  return priceIndexesFor(readDb().pastClients.filter((client) => client.ownerUserId === userId && !client.refusalKeys && !client.doNotContactAt));
}

export type TextPermission = "ok" | "no_phone" | "no_consent" | "stopped" | "later";

/** Why there is no text option, in plain words. */
export const TEXT_NOTE: Record<TextPermission, string> = {
  ok: "",
  no_phone: "No phone number in your file, so there's no text option.",
  no_consent: "Texting is off for this client: we have no record that they agreed to get texts from you.",
  stopped: "Texting is off for this client: they asked not to be texted.",
  later: "It's outside texting hours where this client lives. The text option comes back in the morning.",
};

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
  /** What the home may be worth today, from area prices. For the officer only. */
  homeValue?: HomeValueEstimate;
  /** Marked "I reached out" in the last 90 days. */
  contactedRecently: boolean;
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
  /** Everyone who can be contacted, for the search. */
  everyone: PastClientView[];
  total: number;
  average: MarketAverage | null;
}

type OwnLeads = DbShape["borrowerLeads"];

function textPermission(db: DbShape, leads: OwnLeads, client: PastClientRecord, now: Date): TextPermission {
  const phone = phoneKey(client.phone);
  if (!phone) return "no_phone";
  if (isNumberStopped(db, phone)) return "stopped";
  // The home in the file and the inquiry can be in different time zones. Both have to be inside texting hours.
  const decisions = leads
    .filter((lead) => phoneKey(lead.answers.phone) === phone)
    .map((lead) => {
      const places = [...new Set([client.zipCode, lead.answers.zip])].filter(Boolean);
      const checks = (places.length ? places : [undefined]).map((zip) => canContact({ db, borrowerLeadId: lead.id, channel: "sms", zip, now }));
      return checks.find((check) => !check.allowed) ?? checks[0];
    });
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

export function pastClientList(viewer: TrackerViewer, average: MarketAverage | null, now: Date = new Date(), prices: PriceIndexes = new Map()): PastClientList {
  const db = readDb();
  const ids = trackerOfficerIds(viewer);
  const leads = db.borrowerLeads.filter((lead) => ids.has(lead.assignedLoId));
  const officer = officerFor(viewer.userId);
  const own = db.pastClients.filter((client) => client.ownerUserId === viewer.userId && !client.refusalKeys);

  // "Do not contact" is about the person: it holds on every row with the same phone or email.
  const marked = own.filter((client) => client.doNotContactAt);
  const refusedPhones = new Set(marked.flatMap((client) => client.phone ?? []));
  const refusedEmails = new Set(marked.flatMap((client) => client.email ?? []));

  const rows = own.map((client) => {
    const homeValue = estimateHomeValue(client, client.zipCode ? prices.get(client.zipCode) : undefined, now);
    const flags = pastClientFlags(client, average, homeValue);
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
      ...(homeValue ? { homeValue } : {}),
      contactedRecently: Boolean(client.contactedAt && now.getTime() - Date.parse(client.contactedAt) < CONTACTED_DAYS * DAY),
      doNotContact: doNotContact || refused,
      emailOk: Boolean(client.email) && !doNotContact && !refused,
      textPermission: texting,
      ...(officer && flags.length > 0 && !doNotContact && !refused ? { draft: pastClientDraft(client, officer) } : {}),
    };
    return { view, weight: flagWeight(flags) };
  });
  rows.sort((a, b) => b.weight - a.weight || a.view.name.localeCompare(b.view.name));

  const views = rows.map((row) => row.view);
  const open = views.filter((view) => !view.doNotContact && !view.contactedRecently);
  const worthACheckIn = open.filter((view) => view.reasons.length > 0);
  return {
    worthACheckIn,
    contacted: views.filter((view) => !view.doNotContact && view.contactedRecently),
    doNotContact: views.filter((view) => view.doNotContact),
    others: open.length - worthACheckIn.length,
    everyone: views.filter((view) => !view.doNotContact),
    total: own.length,
    average,
  };
}

/** Finds people on the list by name, address, email or phone. */
export function searchPastClients(list: Pick<PastClientList, "everyone">, search: string): PastClientView[] {
  const words = search.trim().toLowerCase();
  if (!words) return [];
  const digits = /^[\d\s().+-]+$/.test(words) ? words.replace(/\D/g, "") : "";
  return list.everyone.filter(
    (client) => (digits.length >= 4 && client.phone?.includes(digits)) || [client.name, client.address, client.email].some((value) => value?.toLowerCase().includes(words)),
  );
}

/** Checked again at the moment the officer opens a text: hours pass and people opt out while a page is open. */
export function currentTextPermission(viewer: TrackerViewer, id: string, now: Date = new Date()): TextPermission | null {
  const list = pastClientList(viewer, null, now);
  if (list.doNotContact.some((client) => client.id === id)) return "stopped";
  return list.everyone.find((client) => client.id === id)?.textPermission ?? null;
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
    const mine = db.pastClients.filter((client) => client.ownerUserId === userId);
    const own = mine.filter((client) => !client.refusalKeys);
    const byKey = new Map(own.map((client) => [clientKey(client), client]));
    // Someone who asked to be left alone stays that way when they come back under another address.
    const refused = own.filter((client) => client.doNotContactAt);
    const erased = new Map(mine.flatMap((client) => (client.refusalKeys ?? []).map((item) => [item, client] as const)));
    const refusalFor = (input: (typeof clients)[number]) =>
      refused.find((client) => (input.email && client.email === input.email) || (input.phone && client.phone === input.phone)) ??
      // Only a name to go on: treat it as the person of that name who refused.
      (!input.propertyAddress && !input.email && !input.phone ? refused.find((client) => identity(client.borrowerName) === identity(input.borrowerName)) : undefined) ??
      (erased.size ? refusalKeys(userId, input).map((item) => erased.get(item)).find(Boolean) : undefined);
    let count = own.length;
    for (const input of clients) {
      const stop = refusalFor(input)?.doNotContactAt;
      const existing = byKey.get(clientKey(input));
      if (existing) {
        // A blank cell never wipes what is already there, and a refusal keeps the email and phone it was given for.
        const locked = (field: string) => Boolean(existing.doNotContactAt) && ((field === "email" && existing.email) || (field === "phone" && existing.phone));
        for (const [field, value] of Object.entries(input)) if (value !== undefined && !locked(field)) Object.assign(existing, { [field]: value });
        if (stop) existing.doNotContactAt ??= stop;
        existing.importedAt = now.toISOString();
        outcome.updated += 1;
        continue;
      }
      if (count >= MAX_PAST_CLIENTS) {
        outcome.overLimit += 1;
        continue;
      }
      db.pastClients.push({ id: generateId("past"), ownerUserId: userId, importedAt: now.toISOString(), ...input, ...(stop ? { doNotContactAt: stop } : {}) });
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
      if (client.refusalKeys) return [client];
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
