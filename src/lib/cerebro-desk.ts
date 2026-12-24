import { nudgeDraft, withDisclosures } from "@/lib/ai/follow-up-tools";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { officerTimeZone } from "@/lib/appointments";
import { cerebroSendsIt } from "@/lib/cerebro-queue";
import { canContact } from "@/lib/consent";
import { borrowerFacingOfficer, HOUSE_OFFICER_ID, houseOfficerRecord, isDemoOfficer } from "@/lib/crm";
import { readDb, writeDb } from "@/lib/db";
import { emitStageChange } from "@/lib/events/app-events";
import { generateId } from "@/lib/id";
import { leadContext, type LeadContext } from "@/lib/lead-agent/context";
import { followUpsAllowed, todayIn } from "@/lib/loan-stage";
import { isSelfLead, isTestLead } from "@/lib/test-leads";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, DbShape, LoanOfficerRecord } from "@/lib/types";

/**
 * Cerebro's desk work: the small upkeep a loan officer used to do by hand on "My borrowers".
 * Runs with the sender's five-minute timer and only writes when something changed.
 *
 * 1. A follow-up day arrives: Cerebro writes the check-in email and puts it in front of the
 *    officer. It always waits for their OK, whatever their sending setting is, because they picked
 *    that day to get in touch themselves.
 * 2. The officer has been in touch with a new lead (a message they approved went out, or they
 *    answered the borrower's chat): the lead moves from New lead to Contacted.
 * 3. The officer's approved message for a due follow-up went out: the next follow-up is set a week
 *    ahead, so nobody is forgotten.
 *
 * Nothing here sends a message. Drafts go through the same consent, opt-out, licensing and
 * advertising checks as every other one, once when written and again when sent.
 */

export const DUE_DRAFT_NOTE = "The day you picked to follow up is here. Read it, then approve it, or skip it and call them.";
/** Check-in drafts for one borrower's follow-up days, ever. After two, the officer gets a call to make. */
export const MAX_DUE_DRAFTS = 2;
const NEXT_FOLLOW_UP_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DeskSummary {
  drafted: number;
  contacted: number;
  rescheduled: number;
}

interface DeskPlan {
  drafts: CerebroQueuedActionRecord[];
  contacted: Array<{ leadId: string; loId: string; at: string; zip?: string }>;
  reschedule: Array<{ leadId: string; from: string; to: string }>;
}

const isDueDraft = (action: CerebroQueuedActionRecord) => action.kind === "nudge_draft" && action.source === "follow_up_day";

/** The last time this officer was in touch with the borrower through the app. */
function officerTouch(ctx: LeadContext, officerId: string): string | undefined {
  const times = [
    ...(ctx.chat?.messages.filter((message) => message.author === "officer").map((message) => message.createdAt) ?? []),
    ...ctx.actions.filter((action) => action.loId === officerId && action.status === "sent" && action.approvedAt).map((action) => action.sentAt),
  ].filter((iso): iso is string => Boolean(iso) && !Number.isNaN(Date.parse(iso as string)));
  return times.sort().at(-1);
}

function facing(officer: LoanOfficerRecord): LoanOfficerRecord {
  return borrowerFacingOfficer(officer.id === HOUSE_OFFICER_ID ? { ...houseOfficerRecord(), ...officer } : officer);
}

function draftForDueDay(db: DbShape, ctx: LeadContext, officer: LoanOfficerRecord, now: Date): CerebroQueuedActionRecord | null {
  const { lead } = ctx;
  if (!lead.answers.email?.trim() || !followUpsAllowed(ctx.stage, "nurture")) return null;
  if (ctx.appointments.some((item) => item.status !== "cancelled" && Date.parse(item.end) > now.getTime())) return null;
  // One message to a borrower at a time, and at most two of these for the same person.
  // An approved callback or phone script is one the officer handled by hand: it stays "approved"
  // for good and nothing more goes out, so it doesn't count as a message on its way.
  if (ctx.actions.some((action) => action.status === "awaiting_approval" || action.status === "held" || (action.status === "approved" && cerebroSendsIt(action)))) return null;
  const earlier = ctx.actions.filter(isDueDraft);
  if (earlier.length >= MAX_DUE_DRAFTS) return null;
  // The officer already passed on a draft for this same day: they'd rather call.
  if (earlier.some((action) => action.status === "dismissed" && now.getTime() - Date.parse(action.createdAt) < NEXT_FOLLOW_UP_DAYS * DAY_MS)) return null;
  const contact = canContact({ db, borrowerLeadId: lead.id, channel: "email", legacyConsent: lead.answers.contactConsent === true, now });
  if (!contact.allowed && contact.reason !== "quiet_hours") return null;

  const from = facing(officer);
  const draft = nudgeDraft(lead, from, "email");
  const checked = withDisclosures(lead, from, "email", draft.body);
  if ("blocked" in checked) return null;
  if (checkMarketingCompliance({ fields: { message: `${draft.subject ?? ""}\n${checked.body}` }, nmlsId: from.nmlsId, companyNmlsId: from.companyNmlsId }).length > 0) return null;
  const stamp = now.toISOString();
  return {
    id: generateId("cba"),
    createdAt: stamp,
    updatedAt: stamp,
    loId: officer.id,
    borrowerLeadId: lead.id,
    kind: "nudge_draft",
    status: "awaiting_approval",
    // A reason on a waiting item keeps the sender's hands off it until the officer approves
    // (decideDispatch in cerebro-dispatch.ts), including for officers who let Cerebro send alone.
    holdReason: DUE_DRAFT_NOTE,
    channel: "email",
    subject: draft.subject,
    body: checked.body,
    source: "follow_up_day",
  };
}

export function planDesk(db: DbShape, now: Date): DeskPlan {
  const plan: DeskPlan = { drafts: [], contacted: [], reschedule: [] };
  const officers = new Map(db.loanOfficers.filter((officer) => !isDemoOfficer(officer)).map((officer) => [officer.id, officer]));
  const leads = new Map<string, BorrowerLeadRecord>(db.borrowerLeads.map((lead) => [lead.id, lead]));

  for (const crm of db.crmLeads) {
    const lead = leads.get(crm.borrowerLeadId);
    const officer = lead ? officers.get(lead.assignedLoId) : undefined;
    // Only leads with something to look at: a new lead, or a follow-up day.
    if (!lead || !officer || isTestLead(lead) || isSelfLead(lead, officer)) continue;
    const today = todayIn(officerTimeZone(officer), now);
    const due = Boolean(crm.followUpOn && crm.followUpOn <= today);
    const ctx = leadContext(db, lead);
    if (!due && ctx.stage !== "new_lead") continue;
    const touch = officerTouch(ctx, officer.id);

    if (ctx.stage === "new_lead" && touch && touch > (crm.stageUpdatedAt ?? "")) {
      plan.contacted.push({ leadId: lead.id, loId: officer.id, at: touch, zip: lead.answers.zip });
    }
    if (!due || ctx.stage === "closed" || ctx.stage === "lost") continue;
    // Being in touch settles a follow-up only when it came after the officer set that day.
    if (touch && touch > (crm.followUpSetAt ?? "") && todayIn(officerTimeZone(officer), new Date(touch)) >= crm.followUpOn!) {
      const to = new Date(Date.parse(`${today}T12:00:00Z`) + NEXT_FOLLOW_UP_DAYS * DAY_MS).toISOString().slice(0, 10);
      plan.reschedule.push({ leadId: lead.id, from: crm.followUpOn!, to });
      continue;
    }
    const draft = draftForDueDay(db, ctx, officer, now);
    if (draft) plan.drafts.push(draft);
  }
  return plan;
}

export function runCerebroDesk(now: Date = new Date()): DeskSummary {
  const summary: DeskSummary = { drafted: 0, contacted: 0, rescheduled: 0 };
  // Look first without the write lock, which rewrites the whole store.
  const preview = planDesk(readDb(), now);
  if (!preview.drafts.length && !preview.contacted.length && !preview.reschedule.length) return summary;

  const moved: DeskPlan["contacted"] = [];
  writeDb((db) => {
    // Planned again inside the lock: the officer may have changed something in between.
    const plan = planDesk(db, now);
    const crmByLead = new Map(db.crmLeads.map((crm) => [crm.borrowerLeadId, crm]));
    for (const item of plan.contacted) {
      const crm = crmByLead.get(item.leadId);
      if (!crm) continue;
      crm.status = "contacted";
      crm.stageUpdatedAt = item.at;
      crm.stageSetBy = "cerebro";
      moved.push(item);
    }
    for (const item of plan.reschedule) {
      const crm = crmByLead.get(item.leadId);
      if (crm?.followUpOn !== item.from) continue;
      crm.followUpOn = item.to;
      crm.followUpSetAt = now.toISOString();
      summary.rescheduled += 1;
    }
    db.cerebroActions.push(...plan.drafts);
    summary.drafted = plan.drafts.length;
  });
  summary.contacted = moved.length;
  // After the write, never inside it: an event is recorded only for a stage that was saved.
  for (const item of moved) emitStageChange({ leadId: item.leadId, loId: item.loId, from: "new_lead", to: "contacted", zip: item.zip, via: "cerebro" });
  return summary;
}

/** For the timer: a problem here is logged and never stops the emails that are due. */
export function runCerebroDeskSafely(now: Date = new Date()): void {
  try {
    const done = runCerebroDesk(now);
    if (done.drafted || done.contacted || done.rescheduled) {
      console.log(`[cerebro-desk] drafted ${done.drafted} follow-up(s), moved ${done.contacted} to Contacted, set ${done.rescheduled} next follow-up day(s)`);
    }
  } catch (error) {
    console.error("[cerebro-desk] failed", error instanceof Error ? error.message : error);
  }
}
