import { scrubSensitive } from "../sensitive-data";
import type { LeadContext } from "../lead-agent/context";
import { readinessFor } from "../lead-agent/readiness";
import type { LeadScoreReason } from "../scoring/lead-score";
import { creditLabel, intakeState, OCCUPANCY_LABEL, propertyTypeLabel, PURPOSE_LABEL, timelineLabel } from "./intake-state";

/**
 * What Cerebro hands the loan officer before the first call: the borrower's own answers, what is
 * still to ask, and the readiness score with the reasons behind it.
 *
 * The score is the fixed-points score every lead gets (src/lib/scoring/lead-score.ts). It orders
 * who to call first. It is not a credit decision, and it ignores ZIP code, VA interest and every
 * protected trait.
 */
export interface HandoffCard {
  /** 0 to 100. */
  readiness: number;
  band: "hot" | "warm" | "nurture";
  reasons: LeadScoreReason[];
  /** The borrower's answers, only the ones they gave. */
  facts: Array<{ label: string; value: string }>;
  /** Still to ask, in order. */
  missing: string[];
  /** Cerebro's short summary of the chat, when there was one. */
  summary?: string;
}

export function handoffCard(ctx: LeadContext, now: Date = new Date()): HandoffCard {
  const state = intakeState(ctx.lead.answers);
  const readiness = readinessFor(ctx, now);
  const facts: Array<[string, string | undefined]> = [
    ["Loan purpose", state.purpose && PURPOSE_LABEL[state.purpose]],
    ["Property use", state.occupancy && OCCUPANCY_LABEL[state.occupancy]],
    ["Property type", propertyTypeLabel(state.propertyType)],
    ["Price range", state.priceRange],
    ["Timeline", timelineLabel(state.timeline)],
    ["Credit range", creditLabel(state.creditTier)],
  ];
  return {
    readiness: readiness.score,
    band: readiness.band,
    reasons: readiness.reasons,
    facts: facts.flatMap(([label, value]) => (value ? [{ label, value }] : [])),
    missing: state.missing,
    ...(ctx.chat?.summary ? { summary: scrubSensitive(ctx.chat.summary) } : {}),
  };
}
