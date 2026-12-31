import { phoneKey } from "../phone-key";
import { signValue } from "../session";
import type { PastClientRecord } from "../types";

/**
 * "Do not contact" outlives a privacy erase. What stays is a keyed hash of the email and phone,
 * made with the server's own secret, so the person can be recognised if the same loan officer
 * uploads them again, and nobody can read who it was.
 */

export function refusalKeys(ownerUserId: string, contact: { email?: string; phone?: string }): string[] {
  const phone = phoneKey(contact.phone);
  return [contact.email && `email:${contact.email.trim().toLowerCase()}`, phone && `phone:${phone}`]
    .filter(Boolean)
    .map((value) => signValue(`past-client-refusal:${ownerUserId}:${value}`));
}

/** The record left after an erase. */
export function erasedRefusal(client: PastClientRecord, now: Date = new Date()): PastClientRecord {
  const { id, ownerUserId, importedAt, doNotContactAt } = client;
  return { id, ownerUserId, importedAt, borrowerName: "", doNotContactAt: doNotContactAt ?? now.toISOString(), refusalKeys: refusalKeys(ownerUserId, client) };
}
