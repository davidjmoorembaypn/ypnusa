import { latestConsent } from "./consent";
import { generateId } from "./id";
import { phoneKey } from "./phone-key";
import { smsOptInState } from "./sms-opt-in-store";
import type { DbShape, SmsStopRecord } from "./types";

/**
 * Phone numbers that replied STOP, by number. The consent ledgers hold opt-outs by borrower lead
 * and by loan officer opt-in; this list also remembers a number that is in neither, so a STOP from
 * a number we do not know yet still counts if it ever turns up on a lead. Every text is checked
 * against it right before it is sent (src/lib/outreach.ts).
 *
 * Only a START reply from the same phone lifts a STOP. A web form filled in later does not:
 * anyone can type someone else's number into a form.
 */

type Ledgers = Pick<DbShape, "smsStops" | "consents" | "borrowerLeads" | "smsOptIns">;

export interface NumberStop {
  stopped: boolean;
  /** The entry that decides, and when it was made. */
  ref: string;
  at: string;
}

/** Where every number with a STOP or START on file stands, by phoneKey(). */
export function numberStops(db: Ledgers): Map<string, NumberStop> {
  const found = new Map<string, NumberStop>();
  // Newest wins; at the same moment, a STOP wins.
  const consider = (key: string, stopped: boolean, ref: string, at: string) => {
    const known = found.get(key);
    if (key && (!known || at > known.at || (at === known.at && stopped))) found.set(key, { stopped, ref, at });
  };
  for (const record of db.smsStops) consider(record.phone, record.stopped, record.id, record.at);
  // STOP replies from before this list existed are in the other two ledgers.
  for (const lead of db.borrowerLeads) {
    const key = phoneKey(lead.answers.phone);
    if (!key) continue;
    const latest = latestConsent(db, lead.id, "sms");
    if (latest?.source === "sms_stop" && !latest.granted) consider(key, true, latest.id, latest.at);
    if (latest?.source === "sms_start" && latest.granted) consider(key, false, latest.id, latest.at);
  }
  for (const record of db.smsOptIns) {
    if (record.source === "sms_stop") consider(record.phone, true, record.id, record.at);
    if (record.source === "sms_start") consider(record.phone, false, record.id, record.at);
  }
  return found;
}

/** True when this number replied STOP and has not replied START since. */
export function isNumberStopped(db: Ledgers, phone: string | undefined): boolean {
  const key = phoneKey(phone);
  if (!key) return false;
  // Only this number's own rows, so a send does not walk the whole file more than once.
  const own: Ledgers = {
    smsStops: db.smsStops.filter((record) => record.phone === key),
    borrowerLeads: db.borrowerLeads.filter((lead) => phoneKey(lead.answers.phone) === key),
    smsOptIns: db.smsOptIns.filter((record) => record.phone === key),
    consents: db.consents,
  };
  return numberStops(own).get(key)?.stopped === true || smsOptInState(own, key).stoppedByText;
}

/** Adds a STOP or START for a number, unless it already stands that way. For use inside writeDb(). */
export function pushNumberKeyword(db: DbShape, key: string, keyword: "stop" | "start", now = new Date()): void {
  if (!key) return;
  const latest = db.smsStops.filter((record) => record.phone === key).at(-1);
  const stopped = keyword === "stop";
  if (stopped ? latest?.stopped === true : !isNumberStopped(db, key)) return;
  // Never dated before the entry it follows, whatever the server clock did.
  const at = now.toISOString();
  const record: SmsStopRecord = { id: generateId("smsstop"), phone: key, stopped, source: stopped ? "sms_stop" : "sms_start", at: latest && latest.at >= at ? new Date(Date.parse(latest.at) + 1).toISOString() : at };
  db.smsStops.push(record);
}
