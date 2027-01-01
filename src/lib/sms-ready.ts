import { getAiProvider } from "./ai/provider";
import { cerebroPaused } from "./cerebro/configLoader";
import { isPaidEntitlement, resolveOfficerEntitlement } from "./entitlements";
import { publicOfficerPageForUser } from "./officer-profile";
import type { LoanOfficerRecord } from "./types";

/** The texting account from the server's settings, or null when texting is not set up. */
export function textingAccount(): { accountSid: string; authToken: string; fromNumber: string } | null {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();
  return accountSid && authToken && fromNumber ? { accountSid, authToken, fromNumber } : null;
}

/** Cerebro answers borrowers' texts. Off until the server sets CEREBRO_SMS_INTAKE_ENABLED=true and texting is set up. */
export function smsIntakeEnabled(): boolean {
  return process.env.CEREBRO_SMS_INTAKE_ENABLED?.trim().toLowerCase() === "true" && textingAccount() !== null;
}

/** Whether a borrower of this officer who texts back gets an answer. Never invite a reply when this is false. */
export function answersTextsFor(officer: Pick<LoanOfficerRecord, "id"> & Parameters<typeof resolveOfficerEntitlement>[0]): boolean {
  return smsIntakeEnabled() && getAiProvider() !== null && !cerebroPaused() && Boolean(publicOfficerPageForUser(officer.id)) && isPaidEntitlement(resolveOfficerEntitlement(officer));
}
