import type { ChatCapturedFields } from "../types";

/** About 10 seconds of speech. */
export const MAX_WHISPER_LENGTH = 150;

const GOAL: Partial<Record<NonNullable<ChatCapturedFields["leadType"]>, string>> = {
  buyer: "wants to buy a home",
  refinance: "wants to refinance",
  seller: "wants to sell a home",
};

/**
 * What the loan officer hears before taking a transferred call: who it is and what they want. Only
 * the first name and the goal, so nothing private is read out to whoever picks up the phone.
 */
export function whisperText(fields: Pick<ChatCapturedFields, "name" | "leadType" | "purpose"> = {}): string {
  const first = (fields.name ?? "").trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, "").slice(0, 20);
  const goal = (fields.leadType && GOAL[fields.leadType]) ?? "has a home loan question";
  return `Cerebro here with a caller. ${first || "The caller"} ${goal}. Press 1 to take the call.`.slice(0, MAX_WHISPER_LENGTH);
}
