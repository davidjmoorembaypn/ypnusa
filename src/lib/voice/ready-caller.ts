import { readChatSession, readDb } from "../db";
import { leadContext } from "../lead-agent/context";
import { scoreLead } from "../scoring/lead-score";

/** At this score Cerebro offers to put the caller through now instead of waiting to be asked. */
export const READY_SCORE = 80;

/**
 * The caller's readiness, 0 to 100, from the same fixed points as the lead list (scoring/lead-score.ts):
 * timeline, how much they've said, contact details, what they have ready. It ignores ZIP code, name,
 * age, family, veteran status and income. Being on the phone counts like a booked call, because
 * they're already talking. Null until the chat has made a lead.
 *
 * It only decides when to offer the transfer. A caller below it still gets a person by asking.
 */
export function callerScore(sessionId: string | undefined, now: Date = new Date()): number | null {
  const leadId = sessionId ? readChatSession(sessionId)?.borrowerLeadId : undefined;
  if (!leadId) return null;
  const db = readDb();
  const lead = db.borrowerLeads.find((item) => item.id === leadId);
  if (!lead) return null;
  return scoreLead({ lead, chat: leadContext(db, lead).chat, hasAppointment: true, now }).score;
}
