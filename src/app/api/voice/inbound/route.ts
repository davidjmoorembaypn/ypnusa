import { logApiError } from "@/lib/http";
import { inboundStep } from "@/lib/voice/call-flow";
import { voiceEnabled } from "@/lib/voice/settings";
import { readSignedVoiceRequest, REJECT_TWIML, twiml } from "@/lib/voice/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * A loan officer's own Cerebro phone line. Off until CEREBRO_VOICE_ENABLED=true
 * (docs/voice-assistant.md). Every step must be signed by Twilio. The older shared line,
 * /api/voice/incoming, is separate and unchanged.
 */
export async function POST(request: Request) {
  try {
    const signed = await readSignedVoiceRequest(request);
    if ("refused" in signed) return signed.refused;
    if (!voiceEnabled()) return twiml(REJECT_TWIML, 503);
    return twiml(await inboundStep(signed.params, signed.query));
  } catch (error) {
    logApiError("/api/voice/inbound", error);
    return twiml(REJECT_TWIML, 500);
  }
}
