import { trackerOfficerIds, type TrackerViewer } from "../borrower-tracker";
import { cerebroPaused } from "../cerebro/configLoader";
import { canContact, latestConsent } from "../consent";
import { flushDbDurably, readDb, saveChatSession } from "../db";
import { newLeadConversation } from "../lead-conversation";
import { AI_CALL_SOURCE } from "../live-chat";
import { phoneKey } from "../phone-key";
import { isNumberStopped } from "../sms-stops";
import { startCall, updateCall } from "./call-log";
import { outboundDisclosure } from "./disclosures";
import { twilioVoice, type VoiceProvider } from "./provider";
import { lineForOfficer, voiceOutboundEnabled } from "./settings";
import { voiceUrl } from "./twilio";

export type OutboundResult =
  | { ok: true; callId: string }
  | { ok: false; reason: "off" | "no_line" | "not_found" | "no_phone" | "stopped" | "paused" | "no_consent" | "opted_out" | "quiet_hours" | "location_unknown" | "already_called" | "failed" };

/**
 * One call from Cerebro to one of the officer's own leads. It is placed only when every answer is
 * yes: switched on, their line, their lead, no STOP on the number, the borrower's own recorded yes
 * to calls from an AI voice, inside calling hours where they live, and not called in the last 24 hours. No form
 * on the site records that yes at the moment, so today every request ends at "no_consent".
 */
export async function placeCerebroCall(viewer: TrackerViewer, leadId: string, options: { now?: Date; provider?: VoiceProvider } = {}): Promise<OutboundResult> {
  const now = options.now ?? new Date();
  const provider = options.provider ?? twilioVoice;
  if (!voiceOutboundEnabled() || cerebroPaused() || !provider.configured()) return { ok: false, reason: "off" };
  const line = lineForOfficer(viewer.userId);
  if (!line) return { ok: false, reason: "no_line" };
  const db = readDb();
  const mine = trackerOfficerIds({ userId: viewer.userId, email: viewer.email });
  const lead = db.borrowerLeads.find((item) => item.id === leadId && mine.has(item.assignedLoId));
  if (!lead) return { ok: false, reason: "not_found" };
  const phone = phoneKey(lead.answers.phone);
  // US and Canadian numbers only: calling hours elsewhere can't be judged.
  if (phone.length !== 10) return { ok: false, reason: "no_phone" };
  if (isNumberStopped(db, phone)) return { ok: false, reason: "stopped" };
  if (lead.outreachPausedAt) return { ok: false, reason: "paused" };
  // The same person can be more than one lead. A no to calls on any of them counts.
  const refused = db.borrowerLeads.some((item) => phoneKey(item.answers.phone) === phone && (["ai_voice", "call"] as const).some((channel) => latestConsent(db, item.id, channel)?.granted === false));
  if (refused) return { ok: false, reason: "opted_out" };
  const contact = canContact({ db, borrowerLeadId: lead.id, channel: "ai_voice", zip: lead.answers.zip, now });
  if (!contact.allowed) return { ok: false, reason: contact.reason };
  // Nothing below waits before the call is written down, so two clicks can't both get past this.
  const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
  if (db.voiceCalls.some((call) => call.direction === "outbound" && call.phone === phone && call.startedAt > dayAgo)) return { ok: false, reason: "already_called" };

  const session = newLeadConversation({ lead, officer: { userId: line.record.id, slug: line.page.slug }, source: AI_CALL_SOURCE, now });
  saveChatSession(session);
  const call = startCall({
    officerUserId: line.record.id,
    direction: "outbound",
    phone,
    borrowerLeadId: lead.id,
    consentId: latestConsent(db, lead.id, "ai_voice")?.id,
    sessionId: session.id,
    disclosure: outboundDisclosure(line.page.profile.fullName),
    disclosurePlayed: false,
  });
  // The record of the call, and of the day's one try, is on disk before the phone rings.
  flushDbDurably();
  const placed = await provider.placeCall({ to: `+1${phone}`, from: line.number, answerUrl: voiceUrl(`/api/voice/inbound?stage=answered&call=${encodeURIComponent(call.id)}`) });
  updateCall(call.id, placed.ok ? { callSid: placed.callSid } : { outcome: "failed" });
  if (!placed.ok) {
    console.error(`[voice] outbound call not placed: ${placed.reason}`);
    return { ok: false, reason: "failed" };
  }
  return { ok: true, callId: call.id };
}
