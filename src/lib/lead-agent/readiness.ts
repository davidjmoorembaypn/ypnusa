import { scoreLead, type LeadScore } from "../scoring/lead-score";
import { hasBookedCall, type LeadContext } from "./context";

/**
 * Which kind of score this is. "rule_based": the fixed points in scoring/lead-score.ts.
 * "learned": weights fitted from closed and lost loans (not built yet). Anything that shows the
 * score must say which kind it is, so a fixed-points score is never called machine learning.
 */
export type ReadinessKind = "rule_based" | "learned";

export interface Readiness extends LeadScore {
  kind: ReadinessKind;
}

/**
 * The one way the lead agent scores a lead: always with the lead, its chat and whether a call is
 * booked, so the same lead never gets two numbers inside this feature.
 */
export function readinessFor(ctx: LeadContext, now: Date): Readiness {
  const score = scoreLead({ lead: ctx.lead, chat: ctx.chat, hasAppointment: hasBookedCall(ctx), now });
  return { ...score, kind: "rule_based" };
}
