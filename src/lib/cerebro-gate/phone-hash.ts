import { createHmac } from "node:crypto";
import { phoneKey } from "@/lib/phone-key";

/**
 * Phone numbers in the database are kept as a keyed hash (HMAC-SHA256), never as digits. There are
 * only about ten billion US numbers, so a plain hash could be undone by trying them all; the
 * secret key ("pepper") is what prevents that, which is why it lives only in the server settings.
 *
 * Two peppers can be active at once, so one can be replaced without losing a single STOP:
 * new hashes use the newest, and every lookup tries all of them. Each hash starts with its
 * version ("v1:", "v2:"). A pepper must be kept for as long as any row still uses it, and STOP
 * rows are kept for good. See docs/CEREBRO_COMPLIANCE.md, "Replacing a pepper".
 */
export interface PepperRing {
  /** Newest first. New hashes use the first. */
  readonly peppers: ReadonlyArray<{ readonly version: number; readonly key: Buffer }>;
}

export const PEPPER_SETTINGS = ["CEREBRO_PHONE_PEPPER_V1", "CEREBRO_PHONE_PEPPER_V2"] as const;
const MIN_PEPPER_BYTES = 32;

export function createPepperRing(peppers: ReadonlyArray<{ version: number; key: Buffer }>): PepperRing {
  if (peppers.length === 0) throw new Error("A pepper ring needs at least one pepper.");
  for (const { version, key } of peppers) {
    if (!Number.isInteger(version) || version < 1) throw new Error("A pepper version is a whole number from 1.");
    if (key.length < MIN_PEPPER_BYTES) throw new Error(`Pepper v${version} must be at least ${MIN_PEPPER_BYTES} bytes.`);
  }
  if (new Set(peppers.map(({ version }) => version)).size !== peppers.length) throw new Error("Two peppers have the same version.");
  if (new Set(peppers.map(({ key }) => key.toString("hex"))).size !== peppers.length) throw new Error("Two pepper versions hold the same key.");
  return { peppers: [...peppers].sort((a, b) => b.version - a.version) };
}

/**
 * The peppers from the server settings: 32 random bytes each, as base64. Null when none is set.
 * Throws, naming the setting and never its value, when one is set but unusable: carrying on with
 * the other would silently miss every STOP stored under the bad one.
 */
export function pepperRingFromEnv(env: NodeJS.ProcessEnv = process.env): PepperRing | null {
  const configured = { CEREBRO_PHONE_PEPPER_V1: env.CEREBRO_PHONE_PEPPER_V1, CEREBRO_PHONE_PEPPER_V2: env.CEREBRO_PHONE_PEPPER_V2 };
  const peppers = PEPPER_SETTINGS.flatMap((name, index) => {
    const raw = configured[name]?.trim();
    if (!raw) return [];
    const key = Buffer.from(raw, "base64");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || key.length < MIN_PEPPER_BYTES) throw new Error(`${name} is not at least 32 bytes of base64.`);
    return [{ version: index + 1, key }];
  });
  return peppers.length > 0 ? createPepperRing(peppers) : null;
}

/** "+15595120372" however the number was typed, by the same rule STOP handling uses. Null when it is not a full number. */
export function canonicalPhone(raw: string | undefined): string | null {
  const key = phoneKey(raw);
  if (!key || key.length > 15) return null;
  return key.length === 10 ? `+1${key}` : `+${key}`;
}

function hashWith(key: Buffer, version: number, phone: string): string {
  return `v${version}:${createHmac("sha256", key).update(`phone:${phone}`).digest("hex")}`;
}

/** The hash to store: made with the newest pepper. Null when the number is not usable. */
export function computePhoneHash(ring: PepperRing, raw: string | undefined): { hash: string; pepperVersion: number } | null {
  const phone = canonicalPhone(raw);
  if (!phone) return null;
  const { version, key } = ring.peppers[0];
  return { hash: hashWith(key, version, phone), pepperVersion: version };
}

/** Every hash this number may be stored under, newest first. Empty when the number is not usable. */
export function computeLookupCandidates(ring: PepperRing, raw: string | undefined): string[] {
  const phone = canonicalPhone(raw);
  return phone ? ring.peppers.map(({ version, key }) => hashWith(key, version, phone)) : [];
}
