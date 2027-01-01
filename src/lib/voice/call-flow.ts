import { runAssistantTurn } from "../ai/chat-agent";
import { cerebroPaused } from "../cerebro/configLoader";
import { flushDbDurably, readChatSession } from "../db";
import { AI_CALL_SOURCE } from "../live-chat";
import { phoneKey } from "../phone-key";
import type { VoiceCallRecord } from "../types";
import { readCall, startCall, updateCall } from "./call-log";
import { inboundDisclosure, readDisclosureAnswer, STOP_DIGIT } from "./disclosures";
import { lineForNumber, lineForOfficer, voiceEnabled, type VoiceLine } from "./settings";
import { stopRequestReply } from "./stop-request";
import { CONTINUE_TWIML, dialWithWhisperTwiml, gatherAnswerTwiml, gatherSpeechTwiml, HANGUP_TWIML, sayAndHangupTwiml, voiceUrl } from "./twilio";
import { whisperText } from "./whisper";

/**
 * A call on a loan officer's own Cerebro line, one step per request from the phone company:
 * notice and question, then either Cerebro or the officer. Every address used after the first step
 * is signed by Twilio, so the call id in it can't be swapped.
 */

const UNAVAILABLE = "Sorry, this line isn't available right now. Please try again later. Goodbye.";
const OPENING = "Thanks. How can I help you today?";
const REPROMPT = "Sorry, I didn't quite catch that. Go ahead whenever you're ready.";
const NOT_THE_TIME = "No problem. We'll end the call here. Goodbye.";

type Fields = Record<string, string>;

function step(path: "inbound" | "warm-transfer", stage: string, call: VoiceCallRecord): string {
  return voiceUrl(`/api/voice/${path}?stage=${stage}&call=${encodeURIComponent(call.id)}`);
}

function connect(call: VoiceCallRecord, line: VoiceLine, say: string): string {
  const phone = line.page.profile.phone ?? line.record.phone;
  if (!phoneKey(phone)) {
    updateCall(call.id, { outcome: "not_answered" });
    return sayAndHangupTwiml(`${line.page.profile.fullName} can't take the call right now. Please try again later. Goodbye.`);
  }
  updateCall(call.id, { outcome: "connecting" });
  return dialWithWhisperTwiml(say, phone as string, step("warm-transfer", "whisper", call), step("warm-transfer", "done", call));
}

/** The first request of a call someone placed to the officer's line. */
function answer(params: Fields): string {
  const line = voiceEnabled() ? lineForNumber(params.To) : null;
  if (!line) return sayAndHangupTwiml(UNAVAILABLE);
  const disclosure = inboundDisclosure(line.page.profile.fullName);
  const paused = cerebroPaused();
  const call = startCall({ officerUserId: line.record.id, direction: "inbound", phone: phoneKey(params.From), callSid: params.CallSid, disclosure, disclosurePlayed: !paused });
  // Cerebro's kill switch: the caller goes straight to the officer.
  if (paused) return connect(call, line, `Connecting you with ${line.page.profile.fullName}.`);
  return gatherAnswerTwiml(disclosure, step("inbound", "agree", call));
}

/** Someone picked up a call we placed. */
function answered(call: VoiceCallRecord, params: Fields): string {
  if (/^(?:machine|fax)/.test(params.AnsweredBy ?? "")) {
    updateCall(call.id, { outcome: "voicemail" });
    return HANGUP_TWIML;
  }
  updateCall(call.id, { disclosurePlayed: true });
  return gatherAnswerTwiml(call.disclosure, step("inbound", "agree", call));
}

/** No conversation with the AI unless their yes would survive a restart. */
function yesIsOnDisk(): boolean {
  try {
    flushDbDurably();
    return true;
  } catch (error) {
    console.error("[voice] a yes could not be saved, so the AI does not take the call", error);
    return false;
  }
}

async function agree(call: VoiceCallRecord, line: VoiceLine, params: Fields): Promise<string> {
  const speech = params.SpeechResult ?? "";
  const stopped = await stopFor(call, params.Digits === STOP_DIGIT ? "stop calling me" : speech);
  if (stopped) return stopped;
  const said = readDisclosureAnswer({ speech, digits: params.Digits });
  const answeredAt = new Date().toISOString();
  if (said === "yes" && !cerebroPaused()) {
    updateCall(call.id, { agreed: true, answeredAt, outcome: "talking" });
    if (yesIsOnDisk()) return gatherSpeechTwiml(OPENING, step("inbound", "talk", call));
    updateCall(call.id, { agreed: false });
  } else {
    updateCall(call.id, { agreed: said === "yes", answeredAt, outcome: "declined" });
  }
  // They called the officer, so they get the officer. When we called them, a no ends it.
  if (call.direction === "outbound") return sayAndHangupTwiml(NOT_THE_TIME);
  return connect(call, line, `No problem. Connecting you with ${line.page.profile.fullName}.`);
}

async function stopFor(call: VoiceCallRecord, text: string): Promise<string | null> {
  if (!text.trim()) return null;
  const reply = await stopRequestReply({ phone: call.phone, text, callSid: call.callSid });
  if (!reply) return null;
  updateCall(call.id, { outcome: "opted_out" });
  return sayAndHangupTwiml(reply);
}

async function talk(call: VoiceCallRecord, line: VoiceLine, params: Fields): Promise<string> {
  // Nothing said reaches the AI without their yes on record.
  if (!call.agreed) return sayAndHangupTwiml(UNAVAILABLE);
  const speech = (params.SpeechResult ?? "").trim();
  if (!speech) return gatherSpeechTwiml(REPROMPT, step("inbound", "talk", call));
  const stopped = await stopFor(call, speech);
  if (stopped) return stopped;
  const result = await runAssistantTurn({
    mode: "lead_qualification",
    sessionId: call.sessionId,
    officerSlug: line.page.slug,
    userMessage: speech,
    funnelSource: AI_CALL_SOURCE,
    modelPaused: cerebroPaused(),
  });
  if (call.sessionId !== result.sessionId) updateCall(call.id, { sessionId: result.sessionId });
  // Asked for a person, the officer took the chat over, or Cerebro can't answer: a person does.
  if (result.humanMode || !result.providerConfigured) return connect(call, line, `One moment. Connecting you with ${line.page.profile.fullName}.`);
  if (result.handoffRequested) return connect(call, line, result.reply);
  return gatherSpeechTwiml(result.reply, step("inbound", "talk", call));
}

/** /api/voice/inbound: the talking side of a call. */
export async function inboundStep(params: Fields, query: URLSearchParams): Promise<string> {
  const stage = query.get("stage");
  if (!stage) return answer(params);
  const call = readCall(query.get("call"));
  const line = call && voiceEnabled() ? lineForOfficer(call.officerUserId) : null;
  if (!call || !line) return sayAndHangupTwiml(UNAVAILABLE);
  if (stage === "answered") return answered(call, params);
  if (stage === "agree") return agree(call, line, params);
  if (stage === "talk") return talk(call, line, params);
  return sayAndHangupTwiml(UNAVAILABLE);
}

/**
 * /api/voice/warm-transfer: the officer's side. They hear who is calling and press 1. Without the 1
 * (a voicemail box, a busy moment) the caller is never put through, and is told so. These steps run
 * even if the line is switched off in the middle of a call, so nobody is left on a silent line.
 */
export function warmTransferStep(params: Fields, query: URLSearchParams): string {
  const call = readCall(query.get("call"));
  if (!call) return HANGUP_TWIML;
  switch (query.get("stage")) {
    case "whisper": {
      const fields = call.sessionId ? readChatSession(call.sessionId)?.capturedFields : undefined;
      return gatherAnswerTwiml(whisperText(fields), step("warm-transfer", "accept", call), "dtmf");
    }
    case "accept":
      if (params.Digits !== "1") return HANGUP_TWIML;
      updateCall(call.id, { outcome: "transferred" });
      return CONTINUE_TWIML;
    case "done": {
      if (call.outcome === "transferred") return HANGUP_TWIML;
      updateCall(call.id, { outcome: "not_answered" });
      const name = lineForOfficer(call.officerUserId)?.page.profile.fullName ?? "Your loan officer";
      return sayAndHangupTwiml(`${name} can't take the call right now. Please try again later. Goodbye.`);
    }
    default:
      return HANGUP_TWIML;
  }
}
