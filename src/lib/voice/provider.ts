/**
 * Who places a call. Twilio is the only one built. Another service (Vapi, Retell) can be added by
 * writing one more VoiceProvider; the checks before a call and the routes stay the same.
 */

const TIMEOUT_MS = 10_000;

export interface PlaceCallInput {
  to: string;
  from: string;
  /** Fetched when the person answers. */
  answerUrl: string;
}

export type PlaceCallResult = { ok: true; callSid: string } | { ok: false; reason: string };

export interface VoiceProvider {
  name: string;
  configured(): boolean;
  placeCall(input: PlaceCallInput): Promise<PlaceCallResult>;
}

function account(): { sid: string; token: string } | null {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  return sid && token ? { sid, token } : null;
}

export const twilioVoice: VoiceProvider = {
  name: "twilio",
  configured: () => account() !== null,
  async placeCall({ to, from, answerUrl }) {
    const login = account();
    if (!login) return { ok: false, reason: "not_configured" };
    try {
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(login.sid)}/Calls.json`, {
        method: "POST",
        headers: { Authorization: `Basic ${Buffer.from(`${login.sid}:${login.token}`).toString("base64")}` },
        // MachineDetection: a voicemail box is told to us as AnsweredBy, and the call hangs up.
        body: new URLSearchParams({ To: to, From: from, Url: answerUrl, Method: "POST", MachineDetection: "Enable", Timeout: "25", Record: "false" }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await response.json().catch(() => ({}))) as { sid?: unknown };
      return response.ok && typeof data.sid === "string" ? { ok: true, callSid: data.sid } : { ok: false, reason: `twilio_${response.status}` };
    } catch {
      return { ok: false, reason: "no_answer_from_twilio" };
    }
  },
};
