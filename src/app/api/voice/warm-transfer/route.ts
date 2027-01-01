import { logApiError } from "@/lib/http";
import { warmTransferStep } from "@/lib/voice/call-flow";
import { readSignedVoiceRequest, REJECT_TWIML, twiml } from "@/lib/voice/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The loan officer's side of a transfer: the whisper, their "press 1", and what follows. Signed by Twilio. */
export async function POST(request: Request) {
  try {
    const signed = await readSignedVoiceRequest(request);
    return "refused" in signed ? signed.refused : twiml(warmTransferStep(signed.params, signed.query));
  } catch (error) {
    logApiError("/api/voice/warm-transfer", error);
    return twiml(REJECT_TWIML, 500);
  }
}
