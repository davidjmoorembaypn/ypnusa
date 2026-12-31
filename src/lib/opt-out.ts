import { appendDirectConsent, latestConsent } from "./consent";
import { readDb, writeDb } from "./db";
import { generateId } from "./id";
import { classifyOptOut, type OptOutIntent, type OptOutKind } from "./opt-out-intent";
import { PAUSED_ON_MESSAGE } from "./outreach-pause";
import { phoneKey } from "./phone-key";
import { alertOfficerOfLead } from "./push-alerts";
import { scrubSensitive } from "./sensitive-data";
import { applyLoanOfficerSmsKeyword } from "./sms-opt-in-store";
import { pushNumberKeyword } from "./sms-stops";
import type { ConsentChannel, DbShape } from "./types";

/**
 * Carries out an opt-out written in ordinary words (src/lib/opt-out-intent.ts):
 *
 * - "Don't text me", "wrong number": no more texts, calls or AI calls to that number, on every lead
 *   that has it. When the request covers email too, email stops as well.
 * - "Not interested": Cerebro's own follow-ups stop. The loan officer can still call.
 * - Unclear: nothing Cerebro sends on its own goes out until the loan officer has read the message
 *   and chosen to resume. The consent on file is not changed.
 *
 * In every case what was queued is cancelled and the loan officer is told.
 */

const NOTE: Record<OptOutKind, string> = {
  stop: "Asked us to stop contacting them",
  wrong_number: "Says this is the wrong number",
  not_interested: "Says they are not interested",
  unclear: "Sent a message that may be asking us to stop",
};

const NEXT: Record<OptOutKind, string> = {
  stop: "Don't contact them on the channels they opted out of.",
  wrong_number: "Don't call or text this number. Check the lead's phone number another way.",
  not_interested: "Cerebro's follow-ups are off. Reach out yourself only if it makes sense.",
  unclear: "Read their message. Cerebro's follow-ups are paused until you resume them on your Borrowers page.",
};

export interface AppliedOptOut extends OptOutIntent {
  /** How many leads it was recorded on. */
  leads: number;
  /** True when the number itself went on the STOP list, so it gets no more texts whatever lead it is on. */
  numberStopped: boolean;
}

function recordOnLead(db: DbShape, leadId: string, intent: OptOutIntent, source: string, words: string, now: Date): boolean {
  const lead = db.borrowerLeads.find((item) => item.id === leadId);
  if (!lead) return false;
  const at = now.toISOString();
  const open = intent.channels.filter((channel) => latestConsent(db, leadId, channel)?.granted !== false);
  for (const channel of open) {
    appendDirectConsent(db, { id: generateId("consent"), borrowerLeadId: leadId, channel, granted: false, source: `${source}:${intent.kind}`, textShown: words, at });
  }
  const alreadyKnown = intent.kind === "unclear" ? Boolean(lead.outreachPausedAt) : open.length === 0;
  if (intent.kind === "unclear") lead.outreachPausedAt ??= at;
  for (const job of db.followUps) {
    const covered = intent.kind === "unclear" || intent.channels.includes(job.channel);
    if (job.borrowerLeadId === leadId && job.status === "pending" && covered) {
      job.status = "cancelled";
      job.lastError = intent.kind === "unclear" ? PAUSED_ON_MESSAGE : `Cancelled: ${NOTE[intent.kind].toLowerCase()}.`;
    }
  }
  if (alreadyKnown) return false;
  db.crmLeads.find((item) => item.borrowerLeadId === leadId)?.notes.push(`${NOTE[intent.kind]}: "${words}"`);
  db.loAlerts.push({
    id: generateId("alert"),
    createdAt: at,
    loId: lead.assignedLoId,
    borrowerLeadId: leadId,
    loanProgram: lead.answers.loanProgram,
    summary: `${lead.answers.name ?? "A borrower"}: ${NOTE[intent.kind].toLowerCase()}. "${words}"`,
    qualificationSummary: lead.qualification,
    suggestedAction: NEXT[intent.kind],
  });
  return true;
}

/** Applies an opt-out to these leads. `source` says where it came from, e.g. "sms_reply" or "chat_assistant:<id>". */
function apply(leadIds: readonly string[], intent: OptOutIntent, source: string, text: string, now: Date, numberKey?: string): AppliedOptOut {
  const words = scrubSensitive(text.trim()).slice(0, 300);
  const stopNumber = numberKey !== undefined && intent.channels.includes("sms") && intent.kind !== "not_interested";
  const told: Array<{ loId: string; borrowerLeadId: string }> = [];
  writeDb((db) => {
    if (stopNumber) pushNumberKeyword(db, numberKey, "stop", now);
    for (const leadId of leadIds) {
      if (!recordOnLead(db, leadId, intent, source, words, now)) continue;
      const lead = db.borrowerLeads.find((item) => item.id === leadId);
      if (lead) told.push({ loId: lead.assignedLoId, borrowerLeadId: leadId });
    }
  });
  if (stopNumber) applyLoanOfficerSmsKeyword(numberKey, "stop");
  for (const alert of told) alertOfficerOfLead({ ...alert, firstAlert: false });
  return { ...intent, leads: leadIds.length, numberStopped: stopNumber };
}

/** For a text or call, where the phone company tells us the number. Null when the words are not an opt-out. */
export function applyOptOutFromNumber(input: { from: string; text: string; source: "sms_reply" | "voice_call"; now?: Date }): AppliedOptOut | null {
  const intent = classifyOptOut(input.text, input.source === "voice_call" ? "call" : "reply");
  const key = phoneKey(input.from);
  if (!intent || !key) return null;
  const leadIds = readDb().borrowerLeads.filter((lead) => phoneKey(lead.answers.phone) === key).map((lead) => lead.id);
  return apply(leadIds, intent, input.source, input.text, input.now ?? new Date(), key);
}

/**
 * For a web chat. Only that chat's own lead is changed: a phone number typed into a web page is not
 * proof of whose it is, so it never goes on the STOP list from here.
 */
export function applyOptOutFromChat(input: { leadId?: string; sessionId: string; text: string; now?: Date }): { channels: ConsentChannel[] } | null {
  const intent = classifyOptOut(input.text, "chat");
  if (!intent || intent.channels.length === 0) return null;
  if (input.leadId) apply([input.leadId], intent, `chat_assistant:${input.sessionId}`, input.text, input.now ?? new Date());
  return { channels: intent.channels };
}
