import crypto from "node:crypto";
import { APP_SITE_URL, MARKETING_SITE_URL } from "@/lib/site";

/**
 * Verifies Twilio's X-Twilio-Signature header for an incoming webhook POST,
 * per https://www.twilio.com/docs/usage/security#validating-requests.
 * Fails closed: a missing auth token, missing signature header, or any
 * mismatch returns false. Callers must reject the request (never fall back
 * to processing it) when this returns false — see `/api/voice/*` routes.
 */
export function validateTwilioSignature(
  fullUrl: string,
  params: Record<string, string>,
  signatureHeader: string | null,
  authToken: string | undefined,
): boolean {
  if (!authToken || !signatureHeader) return false;

  let data = fullUrl;
  for (const key of Object.keys(params).sort()) {
    data += key + params[key];
  }

  const expected = crypto.createHmac("sha1", authToken).update(data, "utf8").digest("base64");

  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(signatureHeader);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Strips markdown and raw URLs from an assistant reply before it's spoken —
 * a TTS voice reading "bracket see how YPN USA works parenthesis h-t-t-p-s
 * colon slash slash..." aloud is worse than just not saying the link at all.
 */
export function toSpeakableText(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "our website")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/[*_#]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const TWIML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>';
const VOICE = "Polly.Joanna";
const NO_INPUT_MESSAGE = "I didn't catch that. Feel free to call back anytime — goodbye for now.";
const NO_ANSWER_MESSAGE =
  "No one's available to take your call right now. Please try again shortly — goodbye for now.";

/** Keeps a leading "+" (if present) and digits only — Twilio's <Number> wants E.164, not "+1-559-512-0372". */
function normalizePhoneForDial(phone: string): string {
  const trimmed = phone.trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return plus + trimmed.replace(/\D/g, "");
}

/**
 * Speaks `text`, then gathers speech and posts the transcript to
 * `actionUrl`. If Gather times out with no speech at all, execution falls
 * through to the trailing <Say>/<Hangup> (Twilio never calls `actionUrl` in
 * that case) — a caller who says nothing gets a graceful goodbye instead of
 * dead air or an infinite loop.
 */
export function gatherSpeechTwiml(text: string, actionUrl: string): string {
  return (
    `${TWIML_HEADER}<Response>` +
    `<Gather input="speech" action="${escapeXml(actionUrl)}" method="POST" speechTimeout="auto" speechModel="phone_call">` +
    `<Say voice="${VOICE}">${escapeXml(toSpeakableText(text))}</Say>` +
    `</Gather>` +
    `<Say voice="${VOICE}">${escapeXml(NO_INPUT_MESSAGE)}</Say>` +
    `</Response>`
  );
}

/**
 * Asks a question a caller can answer by voice or by pressing one key. Silence is an answer too:
 * Twilio posts to `actionUrl` with nothing in it, so the route decides what silence means.
 */
export function gatherAnswerTwiml(text: string, actionUrl: string, input: "speech dtmf" | "dtmf" = "speech dtmf"): string {
  const speech = input === "dtmf" ? "" : ` speechTimeout="auto" speechModel="phone_call"`;
  return (
    `${TWIML_HEADER}<Response>` +
    `<Gather input="${input}" numDigits="1" timeout="6"${speech} actionOnEmptyResult="true" action="${escapeXml(actionUrl)}" method="POST">` +
    `<Say voice="${VOICE}">${escapeXml(toSpeakableText(text))}</Say>` +
    `</Gather>` +
    `</Response>`
  );
}

/**
 * Rings the loan officer and plays them `whisperUrl` before the caller is put through. The caller
 * keeps hearing ringing until the officer accepts. `actionUrl` gets the call back afterwards.
 */
export function dialWithWhisperTwiml(text: string, phoneNumber: string, whisperUrl: string, actionUrl: string): string {
  return (
    `${TWIML_HEADER}<Response>` +
    `<Say voice="${VOICE}">${escapeXml(toSpeakableText(text))}</Say>` +
    `<Dial timeout="20" answerOnBridge="true" action="${escapeXml(actionUrl)}">` +
    `<Number url="${escapeXml(whisperUrl)}">${escapeXml(normalizePhoneForDial(phoneNumber))}</Number>` +
    `</Dial></Response>`
  );
}

/** Says nothing. In a whisper, this is what puts the caller through. */
export const CONTINUE_TWIML = `${TWIML_HEADER}<Response/>`;
export const HANGUP_TWIML = `${TWIML_HEADER}<Response><Hangup/></Response>`;

/** Speaks `text`, then ends the call — used for a graceful, explicit goodbye. */
export function sayAndHangupTwiml(text: string): string {
  return (
    `${TWIML_HEADER}<Response><Say voice="${VOICE}">${escapeXml(toSpeakableText(text))}</Say><Hangup/></Response>`
  );
}

/**
 * Speaks `text` (the assistant's own "connecting you" line), then dials a
 * real person. `actionUrl` is required: without a <Dial action> callback,
 * Twilio moves on to the next verb after ANY dial outcome — including a
 * normal completed call — so a bare trailing <Say>/<Hangup> here would play
 * a "no one's available" apology even after a successful call. Twilio POSTs
 * DialCallStatus to actionUrl once the dial ends; see dialStatusTwiml, which
 * turns that into the right response (silent hangup vs. apology).
 */
export function dialTwiml(text: string, phoneNumber: string, actionUrl: string): string {
  return (
    `${TWIML_HEADER}<Response>` +
    `<Say voice="${VOICE}">${escapeXml(toSpeakableText(text))}</Say>` +
    `<Dial timeout="20" action="${escapeXml(actionUrl)}">${escapeXml(normalizePhoneForDial(phoneNumber))}</Dial>` +
    `</Response>`
  );
}

/**
 * Response to the <Dial action> callback Twilio posts once a handoff dial
 * ends (DialCallStatus form param). A completed call already happened as a
 * normal two-party conversation — just hang up silently. Anything else
 * (busy/no-answer/failed/canceled) gets the apology before hanging up.
 */
export function dialStatusTwiml(dialCallStatus: string): string {
  if (dialCallStatus === "completed") {
    return `${TWIML_HEADER}<Response><Hangup/></Response>`;
  }
  return (
    `${TWIML_HEADER}<Response>` +
    `<Say voice="${VOICE}">${escapeXml(NO_ANSWER_MESSAGE)}</Say>` +
    `<Hangup/>` +
    `</Response>`
  );
}

/** The form fields of a request that Twilio signed, or the refusal to send back. */
export async function readSignedVoiceRequest(request: Request): Promise<{ params: Record<string, string>; query: URLSearchParams } | { refused: Response }> {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const params: Record<string, string> = {};
  for (const [key, value] of (await request.formData()).entries()) if (typeof value === "string") params[key] = value;
  if (!isSignedVoiceRequest(request.url, params, request.headers.get("x-twilio-signature"), authToken)) {
    return { refused: twiml(REJECT_TWIML, authToken ? 403 : 503) };
  }
  return { params, query: new URL(request.url).searchParams };
}

export function twiml(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "Content-Type": "text/xml" } });
}

/** A fixed rejection response for requests that don't verify as genuinely from Twilio. */
export const REJECT_TWIML = `${TWIML_HEADER}<Response><Reject/></Response>`;

/**
 * Where Twilio should send the next request of a call. ypnus.com is the live host;
 * app.ypnus.com has no DNS record, so action URLs built on it never reach the app.
 */
export function voiceUrl(pathAndQuery: string): string {
  return `${MARKETING_SITE_URL}${pathAndQuery}`;
}

/**
 * Twilio signs the exact address it was given. Accept either of this site's host
 * names, as the SMS webhook does, so a number pointed at ypnus.com is not rejected.
 */
export function isSignedVoiceRequest(
  requestUrl: string,
  params: Record<string, string>,
  signatureHeader: string | null,
  authToken: string | undefined,
): boolean {
  const incoming = new URL(requestUrl);
  return [MARKETING_SITE_URL, APP_SITE_URL].some((base) =>
    validateTwilioSignature(`${base}${incoming.pathname}${incoming.search}`, params, signatureHeader, authToken),
  );
}
