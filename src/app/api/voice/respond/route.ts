import { NextResponse } from "next/server";
import { runAssistantTurn } from "@/lib/ai/chat-agent";
import { logApiError } from "@/lib/http";
import { copyKeywordToDatabase } from "@/lib/cerebro-gate/live";
import { flushDbDurably } from "@/lib/db";
import { applyOptOutFromNumber } from "@/lib/opt-out";
import { dialTwiml, gatherSpeechTwiml, REJECT_TWIML, sayAndHangupTwiml, isSignedVoiceRequest, voiceUrl } from "@/lib/voice/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TWIML_HEADERS = { "Content-Type": "text/xml" };
const NO_SPEECH_REPROMPT = "Sorry, I didn't quite catch that — go ahead whenever you're ready.";

/** Said, word for word, after a caller asks us to stop. Compliance wording: the owner approves changes. */
const OPT_OUT_CONFIRMATION = "Understood. We've recorded your request, and we won't call or text this number again. Goodbye.";
const CHANNEL_OPT_OUT_CONFIRMATION = "Understood. We've recorded your request. Goodbye.";

/**
 * Twilio posts here after each <Gather> in the loop this route itself
 * keeps going (see gatherSpeechTwiml's action URL). The caller's turn
 * (SpeechResult, Twilio's own speech-to-text) is run through the exact same
 * chat-agent brain the web widget and /assistant preview use — lead
 * qualification, scheduling, territory checks, and all — so phone callers
 * get the same agent, not a separate, thinner one.
 *
 * Session continuity across turns of one call is carried in the action
 * URL's `sid` query param (the real session id chat-agent minted on the
 * first turn) rather than a cookie, which a phone call has none of. See
 * docs/voice-assistant.md for the full call flow and Twilio setup.
 */
export async function POST(request: Request) {
  try {
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const formData = await request.formData();
    const params: Record<string, string> = {};
    for (const [key, value] of formData.entries()) {
      if (typeof value === "string") params[key] = value;
    }

    const incoming = new URL(request.url);
    const signature = request.headers.get("x-twilio-signature");

    if (!isSignedVoiceRequest(request.url, params, signature, authToken)) {
      return new NextResponse(REJECT_TWIML, { status: authToken ? 403 : 503, headers: TWIML_HEADERS });
    }

    const sessionId = incoming.searchParams.get("sid") || undefined;
    const speech = (params.SpeechResult ?? "").trim();

    if (!speech) {
      // Gather captured *something* (enough to reach this action URL at
      // all) but Twilio's own speech-to-text came back empty — re-prompt on
      // the same session rather than treating it as a real (blank) message.
      const actionUrl = sessionId
        ? voiceUrl(`/api/voice/respond?sid=${encodeURIComponent(sessionId)}`)
        : voiceUrl(`/api/voice/respond`);
      return new NextResponse(gatherSpeechTwiml(NO_SPEECH_REPROMPT, actionUrl), { headers: TWIML_HEADERS });
    }

    const optOut = applyOptOutFromNumber({ from: params.From ?? "", text: speech, source: "voice_call" });
    if (optOut) {
      // On disk before the caller is told it is done.
      flushDbDurably();
      if (optOut.numberStopped) await copyKeywordToDatabase({ phone: params.From ?? "", keyword: "stop", messageSid: params.CallSid });
      // With no lead and no STOP on the number nothing was saved yet: the conversation below keeps it instead.
      if ((optOut.kind === "stop" || optOut.kind === "wrong_number") && (optOut.leads > 0 || optOut.numberStopped)) {
        const both = optOut.channels.includes("sms") && optOut.channels.includes("call");
        return new NextResponse(sayAndHangupTwiml(both ? OPT_OUT_CONFIRMATION : CHANNEL_OPT_OUT_CONFIRMATION), { headers: TWIML_HEADERS });
      }
    }

    const result = await runAssistantTurn({
      mode: "lead_qualification",
      sessionId,
      userMessage: speech,
      funnelSource: "phone_call",
    });

    if (result.handoffRequested && result.handoffPhone) {
      const dialActionUrl = voiceUrl(`/api/voice/dial-status`);
      return new NextResponse(dialTwiml(result.reply, result.handoffPhone, dialActionUrl), { headers: TWIML_HEADERS });
    }

    const actionUrl = voiceUrl(`/api/voice/respond?sid=${encodeURIComponent(result.sessionId)}`);
    return new NextResponse(gatherSpeechTwiml(result.reply, actionUrl), { headers: TWIML_HEADERS });
  } catch (error) {
    logApiError("/api/voice/respond", error);
    return new NextResponse(REJECT_TWIML, { status: 500, headers: TWIML_HEADERS });
  }
}
