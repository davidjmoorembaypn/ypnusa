import { BUSINESS_EMAIL, BUSINESS_PHONE_DISPLAY } from "@/lib/author";
import { isStopKeyword, latestConsent, recordConsent, recordOptOutAllChannels } from "@/lib/consent";
import { cancelPendingFollowUps, flushDbDurably, readDb, writeDb } from "@/lib/db";
import { claimKey, isKeyClaimed } from "@/lib/idempotency";
import { applyOptOutFromNumber } from "@/lib/opt-out";
import { resumeLeadOutreach } from "@/lib/outreach-pause";
import { phoneKey } from "@/lib/phone-key";
import { applyLoanOfficerSmsKeyword } from "@/lib/sms-opt-in-store";
import { pushNumberKeyword } from "@/lib/sms-stops";

/**
 * What to do with a text message a borrower sends to our number.
 *
 * - STOP (and the other carrier opt-out words): every lead with that phone number is opted out
 *   of texts, calls and email in the consent ledger, and anything still queued for them is
 *   cancelled. Nothing is sent to them again unless they opt back in. The number itself goes on
 *   the STOP list too (src/lib/sms-stops.ts), so it counts even when no lead has it yet.
 * - START or UNSTOP: texts are allowed again for those leads. Other channels stay as they were.
 * - HELP or INFO: a short reply saying who this is and how to reach a person or opt out.
 * - An opt-out in ordinary words ("don't text me", "wrong number", "not interested"): carried out the
 *   same way, or the outreach is paused for the loan officer to read it (src/lib/opt-out.ts).
 * - Anything else: no automated reply.
 *
 * The carrier sends its own "you are unsubscribed" confirmation for STOP, so none is sent here.
 */

const START_WORDS = new Set(["start", "unstop"]);
const HELP_WORDS = new Set(["help", "info"]);
const IDEMPOTENCY_SCOPE = "sms_inbound";

export const SMS_HELP_REPLY = `YPN USA: texts about your mortgage request. Help: ${BUSINESS_PHONE_DISPLAY} or ${BUSINESS_EMAIL}. Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out.`;

export interface InboundSmsResult {
  action: "opted_out" | "opted_in" | "outreach_stopped" | "outreach_paused" | "help" | "none" | "duplicate";
  /** How many leads share the sender's phone number. */
  leads: number;
  /** Text to send back, when there is one. */
  reply?: string;
  /** Twilio read it as signing up again, but it is also an answer to us, like "yes". */
  alsoMessage?: boolean;
}

const OPT_OUT_CHANNELS = ["sms", "call", "email", "ai_voice"] as const;

function optedOutEverywhere(leadId: string): boolean {
  const db = readDb();
  return OPT_OUT_CHANNELS.every((channel) => latestConsent(db, leadId, channel)?.granted === false);
}

function keyword(body: string): string {
  return body.trim().toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ");
}

export function handleInboundSms(input: {
  from: string;
  body: string;
  messageSid?: string;
  /** Twilio's own reading of the text, sent when its opt-out handling is on ("STOP", "START", "HELP"). Catches opt-out words in other languages. */
  optOutType?: string;
}): InboundSmsResult {
  const key = phoneKey(input.from);
  const leadIds = key
    ? readDb()
        .borrowerLeads.filter((lead) => phoneKey(lead.answers.phone) === key)
        .map((lead) => lead.id)
    : [];
  const word = keyword(input.body);
  const stop = isStopKeyword(input.body) || input.optOutType === "STOP";
  const start = !stop && (START_WORDS.has(word) || input.optOutType === "START");

  if (!stop && !start && HELP_WORDS.has(word)) return { action: "help", leads: leadIds.length, reply: SMS_HELP_REPLY };
  if (!stop && !start) {
    if (input.messageSid && isKeyClaimed(IDEMPOTENCY_SCOPE, input.messageSid)) return { action: "duplicate", leads: leadIds.length };
    const applied = applyOptOutFromNumber({ from: input.from, text: input.body, source: "sms_reply" });
    if (!applied) return { action: "none", leads: leadIds.length };
    // On disk before the message ID counts as handled, the same as STOP below.
    flushDbDurably();
    if (input.messageSid) claimKey(IDEMPOTENCY_SCOPE, input.messageSid);
    if (applied.numberStopped) return { action: "opted_out", leads: applied.leads };
    return { action: applied.kind === "unclear" ? "outreach_paused" : "outreach_stopped", leads: applied.leads };
  }

  if (stop) {
    // STOP claims its message ID only after every write, and skips leads that are already
    // opted out everywhere. If the server stops part way through and the text is delivered
    // again, the leads that were missed are finished instead of dropped as a duplicate.
    if (input.messageSid && isKeyClaimed(IDEMPOTENCY_SCOPE, input.messageSid)) {
      return { action: "duplicate", leads: leadIds.length };
    }
    writeDb((db) => pushNumberKeyword(db, key, "stop"));
    applyLoanOfficerSmsKeyword(key, "stop");
    for (const leadId of leadIds) {
      if (!optedOutEverywhere(leadId)) recordOptOutAllChannels(leadId, "sms_stop");
      cancelPendingFollowUps(leadId);
    }
    // A failed disk write can leave the opt-out visible only in memory. Return a retryable
    // error in that case, before treating this message ID as already handled.
    flushDbDurably();
    if (input.messageSid) claimKey(IDEMPOTENCY_SCOPE, input.messageSid);
    return { action: "opted_out", leads: leadIds.length };
  }

  // A redelivered START must not add a second set of ledger entries.
  if (input.messageSid && !claimKey(IDEMPOTENCY_SCOPE, input.messageSid).claimed) {
    return { action: "duplicate", leads: leadIds.length };
  }

  writeDb((db) => {
    pushNumberKeyword(db, key, "start");
    // A clear yes answers whatever unclear message paused their outreach.
    for (const lead of db.borrowerLeads) if (leadIds.includes(lead.id)) resumeLeadOutreach(db, lead);
  });
  applyLoanOfficerSmsKeyword(key, "start");
  for (const leadId of leadIds) {
    recordConsent({ borrowerLeadId: leadId, channel: "sms", granted: true, source: "sms_start", textShown: input.body.trim().slice(0, 80) });
  }
  return { action: "opted_in", leads: leadIds.length, ...(START_WORDS.has(word) ? {} : { alsoMessage: true }) };
}
