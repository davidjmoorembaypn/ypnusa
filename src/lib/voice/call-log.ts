import { consentTextVersion } from "../consent";
import { readDb, writeDb } from "../db";
import { generateId } from "../id";
import type { VoiceCallRecord } from "../types";

/**
 * The record of each call on a loan officer's own Cerebro line: what was disclosed, what the person
 * answered, and how it ended. The words themselves are on the linked chat, which already has
 * Social Security numbers and the like taken out.
 */

export const MAX_CALLS = 5_000;

export function startCall(input: Pick<VoiceCallRecord, "officerUserId" | "direction" | "phone" | "disclosure" | "disclosurePlayed"> & Partial<Pick<VoiceCallRecord, "callSid" | "borrowerLeadId" | "consentId" | "sessionId">>): VoiceCallRecord {
  const at = new Date().toISOString();
  const call: VoiceCallRecord = { ...input, id: generateId("call"), startedAt: at, updatedAt: at, disclosureVersion: consentTextVersion(input.disclosure), outcome: "started" };
  writeDb((db) => {
    const extra = db.voiceCalls.length + 1 - MAX_CALLS;
    if (extra > 0) {
      // A call with a saved transcript stays: its number is how an export or erase request finds the words.
      const chats = new Set(db.chatSessions.map((chat) => chat.id));
      const removable = db.voiceCalls.filter((item) => !item.sessionId || !chats.has(item.sessionId)).slice(0, extra);
      const gone = new Set(removable.map((item) => item.id));
      db.voiceCalls = db.voiceCalls.filter((item) => !gone.has(item.id));
    }
    db.voiceCalls.push(call);
  });
  return call;
}

export function readCall(id: string | null | undefined): VoiceCallRecord | null {
  return (id && readDb().voiceCalls.find((call) => call.id === id)) || null;
}

export function updateCall(id: string, change: Partial<Pick<VoiceCallRecord, "callSid" | "disclosurePlayed" | "agreed" | "answeredAt" | "sessionId" | "outcome">>): void {
  writeDb((db) => {
    const call = db.voiceCalls.find((item) => item.id === id);
    if (call) Object.assign(call, change, { updatedAt: new Date().toISOString() });
  });
}
