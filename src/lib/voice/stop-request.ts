import { copyKeywordToDatabase } from "../cerebro-gate/live";
import { flushDbDurably } from "../db";
import { applyOptOutFromNumber } from "../opt-out";

/** Said, word for word, after a caller asks us to stop. Compliance wording: the owner approves changes. */
const OPT_OUT_CONFIRMATION = "Understood. We've recorded your request, and we won't call or text this number again. Goodbye.";
const CHANNEL_OPT_OUT_CONFIRMATION = "Understood. We've recorded your request. Goodbye.";

/**
 * Records "stop calling me" and the like, said on a call. Returns what to say before hanging up, or
 * null when the call goes on. `phone` is the borrower's number, whoever placed the call.
 */
export async function stopRequestReply(input: { phone: string; text: string; callSid?: string }): Promise<string | null> {
  const optOut = applyOptOutFromNumber({ from: input.phone, text: input.text, source: "voice_call" });
  if (!optOut) return null;
  // On disk before the caller is told it is done.
  flushDbDurably();
  if (optOut.numberStopped) await copyKeywordToDatabase({ phone: input.phone, keyword: "stop", messageSid: input.callSid });
  // With no lead and no STOP on the number nothing was saved yet: the conversation keeps it instead.
  if ((optOut.kind !== "stop" && optOut.kind !== "wrong_number") || (optOut.leads === 0 && !optOut.numberStopped)) return null;
  return optOut.channels.includes("sms") && optOut.channels.includes("call") ? OPT_OUT_CONFIRMATION : CHANNEL_OPT_OUT_CONFIRMATION;
}
