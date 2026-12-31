import { consentTextVersion } from "../consent";
import { readDb, writeDb } from "../db";
import { generateId } from "../id";
import type { VoiceCallRecord } from "../types";

/**
 * The record of each call on a loan officer's own Cerebro line: what was disclosed, what the person
 * answered, and how it ended. The words themselves are on the linked chat, which already has
 * Social Security numbers and the like taken out.
 */

const MAX_CALLS = 5_000;

export function startCall(input: Pick<VoiceCallRecord, "officerUserId" | "direction" | "phone" | "disclosure"> & Partial<Pick<VoiceCallRecord, "callSid" | "borrowerLeadId" | "consentId" | "sessionId">>): VoiceCallRecord {
  const at = new Date().toISOString();
  const call: VoiceCallRecord = { ...input, id: generateId("call"), startedAt: at, updatedAt: at, disclosureVersion: consentTextVersion(input.disclosure), outcome: "started" };
  writeDb((db) => {
    db.voiceCalls = [...db.voiceCalls, call].slice(-MAX_CALLS);
  });
  return call;
}

export function readCall(id: string | null | undefined): VoiceCallRecord | null {
  return (id && readDb().voiceCalls.find((call) => call.id === id)) || null;
}

export function updateCall(id: string, change: Partial<Pick<VoiceCallRecord, "callSid" | "agreed" | "answeredAt" | "sessionId" | "offeredTransferAt" | "outcome">>): void {
  writeDb((db) => {
    const call = db.voiceCalls.find((item) => item.id === id);
    if (call) Object.assign(call, change, { updatedAt: new Date().toISOString() });
  });
}
