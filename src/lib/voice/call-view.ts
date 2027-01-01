import { readDb } from "../db";
import { transcriptMessages, type ChatTranscriptMessage } from "../live-chat";
import type { VoiceCallRecord } from "../types";

const MAX_CALLS_SHOWN = 50;

const OUTCOME: Record<VoiceCallRecord["outcome"], string> = {
  started: "Hung up early",
  talking: "Talked with Cerebro",
  declined: "Didn't want the AI",
  connecting: "Ringing you",
  transferred: "Put through to you",
  not_answered: "You didn't pick up",
  opted_out: "Asked us to stop",
  voicemail: "Reached voicemail",
  failed: "Call didn't go through",
};

export interface CallView {
  id: string;
  at: string;
  who: string;
  outcome: string;
  disclosure: string;
  answer: string;
  transcript: ChatTranscriptMessage[];
}

/** The signed-in officer's own calls, newest first. */
export function callsFor(userId: string): CallView[] {
  const db = readDb();
  return db.voiceCalls
    .filter((call) => call.officerUserId === userId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, MAX_CALLS_SHOWN)
    .map((call) => {
      const chat = call.sessionId ? db.chatSessions.find((item) => item.id === call.sessionId) : undefined;
      return {
        id: call.id,
        at: call.startedAt,
        who: `${chat?.capturedFields.name || call.phone || "Unknown number"}${call.direction === "outbound" ? " (Cerebro called)" : ""}`,
        outcome: OUTCOME[call.outcome],
        disclosure: call.disclosurePlayed ? call.disclosure : "Not played on this call.",
        answer: call.agreed === undefined ? "None" : call.agreed ? "Yes" : "No, or not a clear yes",
        transcript: chat ? transcriptMessages(chat) : [],
      };
    });
}
