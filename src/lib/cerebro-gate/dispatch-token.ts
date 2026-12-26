import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { signValue } from "@/lib/session";

/**
 * A signed, short-lived "this exact message may go out" note, made when the gate allows a message
 * and checked again right before it is handed to the texting provider. It covers the message, the
 * officer, the rules version, the text itself (as a hash) and which try this is, so a message
 * edited, moved to another officer or replayed after that moment is refused.
 *
 * It is not what makes a send happen once: the lease does that (leases.ts). The attempt number ties
 * the two together, so a token from an earlier, lost lease is no good either.
 */
export interface DispatchTokenFields {
  eventId: string;
  tenantId: string;
  policyVersion: string;
  payloadHash: string;
  /** The lease's attempt number. */
  attempt: number;
  /** Seconds since 1970. */
  expiresAtUnix: number;
}

export interface SignedDispatchToken extends DispatchTokenFields {
  /** HMAC-SHA256, 64 lower-case hex digits. */
  sigHex: string;
}

export const DISPATCH_TOKEN_SECONDS = 60;
const MIN_SECRET_LENGTH = 32;

/**
 * CEREBRO_DISPATCH_SIGNING_KEY when set (32 characters or more). Otherwise derived from the app's
 * own signing key, the way approval cards are (src/lib/cerebro/hitlGate.ts), so there is always a
 * real key in production and never one written in code.
 */
export function dispatchSigningKey(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.CEREBRO_DISPATCH_SIGNING_KEY?.trim();
  if (configured) {
    if (configured.length < MIN_SECRET_LENGTH) throw new Error(`CEREBRO_DISPATCH_SIGNING_KEY must be at least ${MIN_SECRET_LENGTH} characters.`);
    return configured;
  }
  return signValue("cerebro-dispatch-key-v1");
}

/** JSON, not values joined with "|": a "|" inside an id could otherwise make two different tokens sign the same text. */
function canonical(fields: DispatchTokenFields): string {
  return JSON.stringify(["cerebro-dispatch-v1", fields.eventId, fields.tenantId, fields.policyVersion, fields.payloadHash, fields.attempt, fields.expiresAtUnix]);
}

export function payloadHashOf(channel: string, to: string, body: string): string {
  return createHash("sha256").update(JSON.stringify([channel, to, body])).digest("hex");
}

export function signDispatchToken(secret: string, fields: DispatchTokenFields): SignedDispatchToken {
  if (secret.length < MIN_SECRET_LENGTH) throw new Error("The dispatch signing key is too short.");
  const { eventId, tenantId, policyVersion, payloadHash, attempt, expiresAtUnix } = fields;
  const clean = { eventId, tenantId, policyVersion, payloadHash, attempt, expiresAtUnix };
  return { ...clean, sigHex: createHmac("sha256", secret).update(canonical(clean)).digest("hex") };
}

/**
 * True only for an unexpired token signed with this key whose fields are exactly `expected`: what
 * is about to be sent, worked out again from the message in hand and not read from the token.
 */
export function verifyDispatchToken(
  secret: string,
  token: SignedDispatchToken,
  expected: Omit<DispatchTokenFields, "expiresAtUnix">,
  nowUnix = Math.floor(Date.now() / 1000),
): boolean {
  if (!Number.isSafeInteger(token.expiresAtUnix) || token.expiresAtUnix <= nowUnix) return false;
  // Buffer.from(hex) drops what it cannot read, so the shape is checked first.
  if (typeof token.sigHex !== "string" || !/^[0-9a-f]{64}$/.test(token.sigHex)) return false;
  const signature = signDispatchToken(secret, token).sigHex;
  if (!timingSafeEqual(Buffer.from(token.sigHex, "hex"), Buffer.from(signature, "hex"))) return false;
  return (
    token.eventId === expected.eventId && token.tenantId === expected.tenantId && token.policyVersion === expected.policyVersion &&
    token.payloadHash === expected.payloadHash && token.attempt === expected.attempt
  );
}
