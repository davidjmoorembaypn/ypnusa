import { officerTimeZone } from "../appointments";
import { BUSINESS_ADDRESS_LINE, BUSINESS_NAME } from "../business-profile";
import { trackerOfficerIds } from "../borrower-tracker";
import { zipToState } from "../compliance/zip-state";
import { latestConsent } from "../consent";
import { readDb, writeDbDurably } from "../db";
import { escapeHtml, sendEmail } from "../email";
import { resolveOfficerEntitlement } from "../entitlements";
import { localDay, localHour } from "../officer-local-time";
import { generateId } from "../id";
import { hasFeature } from "../plan-features";
import { signValue, verifySignedValue } from "../session";
import { MARKETING_SITE_URL } from "../site";
import type { AgentOnboardingRecord, DbShape, PastClientRecord } from "../types";
import type { UnsubscribeOutcome } from "../unsubscribe";
import { pastClientDraft } from "./drafts";
import { refusalKeys } from "./refusals";
import type { MarketAverage } from "./rules";
import { currentAverage, officerFor, pastClientList, pricesFor, type PastClientList } from "./store";

/**
 * Check-in emails that go out by themselves to a loan officer's own past clients, when the page
 * would show that client as worth a check-in. Off until the officer turns it on and confirms the
 * statement below.
 *
 * What the client gets is the same check-in the officer can send by hand (drafts.ts). It never
 * says why it was sent: no rate, saving, home value, equity or payment. Commercial email rules
 * (CAN-SPAM) do not ask for consent first, but do ask for an honest sender, "this is an
 * advertisement", a postal address and a working way to stop, so every email carries all four.
 *
 * Limits: weekdays 9 AM to 4 PM the officer's time, at most MAX_PER_DAY a day, one email per
 * person in REST_DAYS, and only to a state the officer lists a license for.
 */

/** Compliance text: do not reword without the owner's approval. Kept with the date the officer agreed. */
export const AUTO_EMAIL_STATEMENT =
  "The people on this list are my own past clients. They gave me their email address, and my company lets me email them through YPN USA.";

export const MAX_PER_DAY = 10;
export const REST_DAYS = 180;
/** A client who closed less than this long ago is left alone. */
export const SETTLE_DAYS = 180;
const START_HOUR = 9;
const LAST_HOUR = 16;
const DAY = 86_400_000;

const older = (iso: string | undefined, days: number, now: Date) => !iso || now.getTime() - Date.parse(iso) >= days * DAY;

/** Anyone who has told YPN USA, or any loan officer on it, to stop emailing this address. */
function saidStop(db: DbShape, email: string): boolean {
  return (
    db.pastClients.some((client) => client.doNotContactAt && client.email === email) ||
    db.borrowerLeads.some((lead) => lead.answers.email?.trim().toLowerCase() === email && latestConsent(db, lead.id, "email")?.granted === false)
  );
}

/** Who gets the next emails, best reason first. Pure: the same answer is shown on the page and used by the sender. */
export function dueClients(db: DbShape, ownerUserId: string, list: Pick<PastClientList, "worthACheckIn">, licensedStates: ReadonlySet<string>, now: Date): PastClientRecord[] {
  const own = db.pastClients.filter((client) => client.ownerUserId === ownerUserId);
  const byId = new Map(own.map((client) => [client.id, client]));
  const restedEmails = new Set(own.filter((client) => client.email && !older(client.autoEmailedAt, REST_DAYS, now)).map((client) => client.email!));
  const seen = new Set<string>();
  return list.worthACheckIn.flatMap((view) => {
    const client = byId.get(view.id);
    if (!client?.email || !view.emailOk || !view.draft?.ok) return [];
    if (!client.closeDate || !older(client.closeDate, SETTLE_DAYS, now) || !older(client.contactedAt, REST_DAYS, now)) return [];
    const state = client.zipCode ? zipToState(client.zipCode) : null;
    if (!state || !licensedStates.has(state)) return [];
    // Two loans, one person: one email.
    if (seen.has(client.email) || restedEmails.has(client.email) || saidStop(db, client.email)) return [];
    seen.add(client.email);
    return [client];
  });
}

/**
 * Who an unsubscribe link is for: the client, the loan officer, and a keyed hash of the email. The
 * hash is there for a link pressed after the officer removed the list, so a new upload of the same
 * person still finds the refusal.
 */
export function unsubscribeRef(client: Pick<PastClientRecord, "id" | "ownerUserId" | "email">): string {
  return Buffer.from(JSON.stringify([client.id, client.ownerUserId, refusalKeys(client.ownerUserId, { email: client.email })[0] ?? ""])).toString("base64url");
}

export function pastClientToken(ref: string): string {
  return signValue(`unsub-past:${ref}`);
}

function link(path: string, client: PastClientRecord): string {
  const ref = unsubscribeRef(client);
  return `${MARKETING_SITE_URL}${path}?${new URLSearchParams({ p: ref, t: pastClientToken(ref) })}`;
}

export function autoEmail(client: PastClientRecord, officer: NonNullable<ReturnType<typeof officerFor>>): { subject: string; html: string; headers: Record<string, string> } | null {
  const draft = pastClientDraft(client, officer, { stopLink: true });
  if (!draft.ok) return null;
  const first = escapeHtml((officer.name ?? "").split(/\s+/)[0] || "your loan officer");
  const name = escapeHtml(officer.name ?? "your loan officer");
  const footer = [
    `This is an advertisement from ${name}, NMLS #${escapeHtml(officer.nmlsId ?? "")}.`,
    `<a href="${escapeHtml(link("/unsubscribe", client))}">Unsubscribe</a> and ${first} won't email you like this again.`,
    escapeHtml(`${BUSINESS_NAME}, ${BUSINESS_ADDRESS_LINE}`),
  ].join("<br>");
  return {
    subject: draft.subject,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#13254a"><p style="font-size:13px;color:#555;margin:0 0 16px">Sent by Cerebro, the AI assistant for ${name}. Reply to reach ${first} directly.</p>${escapeHtml(draft.body).replace(/\n/g, "<br>")}<hr style="border:none;border-top:1px solid #ddd;margin:20px 0"><p style="font-size:12px;color:#555">${footer}</p></div>`,
    headers: { "List-Unsubscribe": `<${link("/api/unsubscribe", client)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** The unsubscribe link in one of these emails. It holds for every loan with the same email, and for every loan officer's automatic emails. */
export function unsubscribePastClient(ref: string, token: string, now: Date = new Date()): UnsubscribeOutcome {
  if (!/^[\w-]{1,1000}$/.test(ref) || !token || !verifySignedValue(`unsub-past:${ref}`, token)) return "invalid";
  // Signed by this server just above, so the shape is known.
  const [id, ownerUserId, key] = JSON.parse(Buffer.from(ref, "base64url").toString("utf8")) as [string, string, string];
  try {
    writeDbDurably((db) => {
      const client = db.pastClients.find((item) => item.id === id);
      if (client) client.doNotContactAt ??= now.toISOString();
      else if (key && !db.pastClients.some((item) => item.ownerUserId === ownerUserId && item.refusalKeys?.includes(key)))
        db.pastClients.push({ id: generateId("past"), ownerUserId, importedAt: now.toISOString(), borrowerName: "", doNotContactAt: now.toISOString(), refusalKeys: [key] });
    });
    return "unsubscribed";
  } catch {
    return "not_saved";
  }
}

/** Turns the emails on (with the statement the officer ticked) or off. */
export function setAutoEmails(userId: string, on: boolean, now: Date = new Date()): boolean {
  let saved = false;
  writeDbDurably((db) => {
    const record = db.agentOnboarding.find((item) => item.userId === userId);
    if (!record) return;
    saved = true;
    if (on) record.pastClientEmails = { onSince: now.toISOString(), statement: AUTO_EMAIL_STATEMENT };
    else delete record.pastClientEmails;
  });
  return saved;
}

/** States the officer lists a license for. */
export function licensedStates(record: Pick<AgentOnboardingRecord, "officerProfile"> | null): Set<string> {
  return new Set((record?.officerProfile?.licenses ?? []).map((license) => license.state));
}

interface Deps {
  send?: typeof sendEmail;
  average?: () => Promise<MarketAverage | null>;
  prices?: typeof pricesFor;
}

/** One scheduled run. Returns how many emails went out. A problem with one officer never stops the others. */
export async function runPastClientEmails(now: Date = new Date(), { send = sendEmail, average = currentAverage, prices = pricesFor }: Deps = {}): Promise<number> {
  const accounts = readDb().agentOnboarding.filter((record) => record.pastClientEmails);
  let sent = 0;
  let rate: MarketAverage | null | undefined;
  for (const account of accounts) {
    try {
      const viewer = { userId: account.userId, email: account.email };
      const ids = trackerOfficerIds(viewer);
      const officerRecord = readDb().loanOfficers.find((item) => ids.has(item.id));
      const officer = officerFor(account.userId);
      if (!officerRecord || !officer || !account.email.includes("@")) continue;
      if (!hasFeature(resolveOfficerEntitlement(officerRecord), "past_clients")) continue;
      const zone = officerTimeZone(officerRecord);
      const hour = localHour(now, zone);
      const weekday = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(now);
      if (weekday === "Sat" || weekday === "Sun" || hour < START_HOUR || hour >= LAST_HOUR) continue;
      const today = localDay(now, zone);
      const sentToday = readDb().pastClients.filter((client) => client.ownerUserId === account.userId && client.autoEmailedAt && localDay(new Date(client.autoEmailedAt), zone) === today).length;
      if (sentToday >= MAX_PER_DAY) continue;

      rate = rate === undefined ? await average() : rate;
      const list = pastClientList(viewer, rate, now, await prices(account.userId));
      for (const { id } of dueClients(readDb(), account.userId, list, licensedStates(account), now).slice(0, MAX_PER_DAY - sentToday)) {
        // Saved before it is sent, on fresh data: a restart can lose an email, but never sends one twice,
        // and an unsubscribe or a switch-off that arrived meanwhile counts.
        let claimed: PastClientRecord | undefined;
        writeDbDurably((db) => {
          const client = db.pastClients.find((item) => item.id === id);
          const stillOn = db.agentOnboarding.some((item) => item.userId === account.userId && item.pastClientEmails);
          if (!client?.email || !stillOn || saidStop(db, client.email) || !older(client.autoEmailedAt, REST_DAYS, now)) return;
          client.autoEmailedAt = now.toISOString();
          claimed = { ...client };
        });
        const email = claimed ? autoEmail(claimed, officer) : null;
        const result = claimed?.email && email ? await send({ to: claimed.email, replyTo: account.email, fromName: officer.name, ...email }) : { sent: false };
        if (result.sent) {
          sent += 1;
          continue;
        }
        if (!claimed) continue;
        // Nothing went out: free the client for a later run, and leave the rest for then too.
        writeDbDurably((db) => {
          const client = db.pastClients.find((item) => item.id === id);
          if (client) delete client.autoEmailedAt;
        });
        break;
      }
    } catch (error) {
      console.error("[past-client-emails] failed for one officer", error instanceof Error ? error.message : error);
    }
  }
  return sent;
}
