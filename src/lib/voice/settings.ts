import { readDb } from "../db";
import { resolveOfficerEntitlement, tierAtLeast } from "../entitlements";
import { publicOfficerPageForUser, type PublicOfficerPage } from "../officer-profile";
import { phoneKey } from "../phone-key";
import type { LoanOfficerRecord } from "../types";

/**
 * The off switches for Cerebro's own phone line per loan officer, and whose line a number is.
 * Both are off unless the server sets them to "true". The older shared line (/api/voice/incoming)
 * does not use any of this.
 */

const on = (name: string) => process.env[name]?.trim().toLowerCase() === "true";

export function voiceEnabled(): boolean {
  return on("CEREBRO_VOICE_ENABLED") && Boolean(process.env.TWILIO_AUTH_TOKEN?.trim());
}

/** Calls Cerebro places. Needs the line itself to be on too. */
export function voiceOutboundEnabled(): boolean {
  return voiceEnabled() && on("CEREBRO_VOICE_OUTBOUND_ENABLED");
}

/** CEREBRO_VOICE_NUMBERS: {"+15595550100":"officer account id"}. A broken value means no lines. */
function lines(): Array<[number: string, userId: string]> {
  try {
    const parsed: unknown = JSON.parse(process.env.CEREBRO_VOICE_NUMBERS?.trim() || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    return Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string" && phoneKey(entry[0]) !== "");
  } catch {
    console.error("[voice] CEREBRO_VOICE_NUMBERS is not valid JSON; no line is answered.");
    return [];
  }
}

export interface VoiceLine {
  number: string;
  record: LoanOfficerRecord;
  page: PublicOfficerPage;
}

/** The officer's line, only while they are on the Exclusive plan and their page is live. */
export function lineForOfficer(userId: string): VoiceLine | null {
  const number = lines().find(([, owner]) => owner === userId)?.[0];
  const record = readDb().loanOfficers.find((officer) => officer.id === userId);
  const page = publicOfficerPageForUser(userId);
  if (!number || !record || !page || !tierAtLeast(resolveOfficerEntitlement(record), "elite")) return null;
  return { number, record, page };
}

export function lineForNumber(dialed: string | undefined): VoiceLine | null {
  const key = phoneKey(dialed);
  const owner = key ? lines().find(([number]) => phoneKey(number) === key)?.[1] : undefined;
  return owner ? lineForOfficer(owner) : null;
}
