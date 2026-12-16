import { checkMarketingCompliance } from "../ai/marketing-compliance";
import { officerTimeZone } from "../appointments";
import { canContact } from "../consent";
import { isDemoOfficer } from "../crm";
import { readDb, writeDb } from "../db";
import { generateId } from "../id";
import { followUpsAllowed } from "../loan-stage";
import { localDay, localHour } from "../officer-local-time";
import { isLiveSubscription } from "../subscription-live";
import { isSelfLead, isTestLead } from "../test-leads";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, DbShape, LeadAgentPick, LeadAgentRunRecord, LoanOfficerRecord } from "../types";
import { leadContext } from "./context";
import { leadPickDraft, signalReason, type LeadPickDraft } from "./drafts";
import { readinessFor } from "./readiness";
import { officerContactAt, QUIET_DAYS, SIGNAL_FRESH_DAYS, signalsForLead, type LeadSignal, type LeadSignalType } from "./signals";

/**
 * Cerebro's daily lead run. Once a morning, for each loan officer on a live paid plan, it picks
 * up to five borrowers worth contacting today, says why in plain words, and where a message is
 * allowed queues an email draft that waits for the officer's approval.
 *
 * Nothing here is sent to a borrower. The drafts are the approval-only kind `lead_pick_draft`
 * (APPROVAL_ONLY_KINDS in cerebro-dispatch.ts), and the usual consent, opt-out and advertising
 * checks run again when an approved one is sent.
 *
 * Ranking uses only what the borrower did on the platform (signals.ts) and the readiness score
 * (readiness.ts). It never reads a ZIP code, age, family status or any protected trait.
 *
 * Off unless CEREBRO_LEAD_AGENT_ENABLED=true in the app settings.
 */

export function leadAgentEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CEREBRO_LEAD_AGENT_ENABLED?.trim().toLowerCase() === "true";
}

export const MAX_PICKS = 5;
/** Lead drafts queued for one officer in one of their days, across every run that day. */
export const MAX_DRAFTS_PER_DAY = 5;
/** No second lead draft for the same borrower inside this many days, whatever happened to the first. */
export const DRAFT_COOLDOWN_DAYS = 7;
export const MAX_RUNS_KEPT_PER_OFFICER = 60;
/** The daily run happens in the same morning hours as the catch-up email, officer's time. */
const RUN_FIRST_HOUR = 7;
const RUN_LAST_HOUR = 11;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Which event leads the reason when a borrower has several: the most pressing first. */
const SIGNAL_PRIORITY: readonly LeadSignalType[] = ["missed_call", "asked_for_prequal", "returned", "asked_for_rates", "booked", "loan_milestone", "gone_quiet"];

/** Queue items that mean a message for the borrower is already in hand. */
const IN_HAND: ReadonlySet<CerebroQueuedActionRecord["status"]> = new Set(["awaiting_approval", "approved", "held"]);

type PlanSource = Pick<DbShape, "borrowerLeads" | "crmLeads" | "chatSessions" | "appointments" | "cerebroActions" | "followUps" | "consents">;

export interface PlannedPick extends LeadAgentPick {
  /** The email to queue, when `nextStep` is "draft". */
  draft?: LeadPickDraft;
}

export interface LeadRunPlan {
  leadsLooked: number;
  picks: PlannedPick[];
}

function isFreshSignal(signal: LeadSignal, now: number): boolean {
  const at = Date.parse(signal.occurredAt);
  // A milestone stays on the list for a week; everything else for SIGNAL_FRESH_DAYS.
  const days = signal.type === "loan_milestone" ? QUIET_DAYS : SIGNAL_FRESH_DAYS;
  return at <= now && now - at <= days * DAY_MS;
}

function within(iso: string | undefined, from: number, to: number): boolean {
  const at = iso ? Date.parse(iso) : Number.NaN;
  return !Number.isNaN(at) && at >= from && at <= to;
}

interface Candidate {
  lead: BorrowerLeadRecord;
  closed: boolean;
  signal?: LeadSignal;
  fresh: boolean;
  score: number;
  band: LeadAgentPick["band"];
}

/**
 * Who Cerebro would pick for this officer right now, and what it would do about each. Reads
 * only; `runLeadAgentForOfficer` queues the drafts and saves the record.
 */
export function planLeadRun(db: PlanSource, officer: LoanOfficerRecord, now: Date): LeadRunPlan {
  const nowMs = now.getTime();
  const candidates: Candidate[] = [];
  let leadsLooked = 0;

  for (const lead of db.borrowerLeads) {
    if (lead.assignedLoId !== officer.id) continue;
    try {
      if (isTestLead(lead) || isSelfLead(lead, officer)) continue;
      const ctx = leadContext(db, lead);
      const closed = ctx.stage === "closed";
      if (!closed && ctx.stage !== "new_lead" && ctx.stage !== "contacted") continue;
      const signals = signalsForLead(ctx, now).sort((a, b) => SIGNAL_PRIORITY.indexOf(a.type) - SIGNAL_PRIORITY.indexOf(b.type));
      if (closed && signals.length === 0) continue;
      leadsLooked += 1;
      const signal = signals.find((item) => isFreshSignal(item, nowMs)) ?? signals[0];
      const fresh = Boolean(signal && isFreshSignal(signal, nowMs));
      const readiness = readinessFor(ctx, now);
      const contactAt = officerContactAt(ctx);
      const contactedThisWeek = contactAt !== undefined && nowMs - Date.parse(contactAt) < QUIET_DAYS * DAY_MS;
      // Without a fresh event, only a warm or hot borrower nobody has been in touch with this week.
      const worthIt = fresh || (!closed && readiness.band !== "nurture" && !contactedThisWeek);
      if (!worthIt) continue;
      candidates.push({ lead, closed, signal: fresh ? signal : undefined, fresh, score: readiness.score, band: readiness.band });
    } catch (error) {
      // One malformed record must not cost the officer the rest of their list.
      console.error("[lead-agent] skipped one lead", error instanceof Error ? error.message : error);
    }
  }

  candidates.sort(
    (a, b) =>
      Number(b.fresh) - Number(a.fresh) ||
      b.score - a.score ||
      (b.signal?.occurredAt ?? "").localeCompare(a.signal?.occurredAt ?? "") ||
      a.lead.id.localeCompare(b.lead.id),
  );

  const today = localDay(now, officerTimeZone(officer));
  let draftsToday = db.cerebroActions.filter(
    (item) => item.loId === officer.id && item.kind === "lead_pick_draft" && localDay(new Date(item.createdAt), officerTimeZone(officer)) === today,
  ).length;

  const picks = candidates.slice(0, MAX_PICKS).map((candidate): PlannedPick => {
    const { lead, signal } = candidate;
    const base = {
      leadId: lead.id,
      score: candidate.score,
      band: candidate.band,
      ...(signal ? { signal: signal.type } : {}),
      reason: `${signalReason(signal, now)}. Readiness ${candidate.score} (rule-based score).`,
    };
    const mine = db.cerebroActions.filter((item) => item.borrowerLeadId === lead.id);

    if (candidate.closed) {
      // Past-client check-ins have their own runner and setting; this run never drafts one.
      const checkIn = mine.find((item) => item.kind === "past_client_checkin_draft" && item.checkInMilestone === signal?.detail);
      if (!checkIn) return { ...base, nextStep: "call", note: "Call them: no check-in email was drafted." };
      const waiting = checkIn.status === "awaiting_approval";
      return { ...base, nextStep: "none", note: waiting ? "A check-in email is waiting for your approval." : "The check-in email is already handled.", actionId: checkIn.id };
    }
    if (signal?.type === "booked") return { ...base, nextStep: "call", note: "A call is booked: nothing to send." };

    const contact = canContact({ db, borrowerLeadId: lead.id, channel: "email", legacyConsent: lead.answers.contactConsent === true, now });
    // Quiet hours hold a send, not a draft.
    if (!contact.allowed && contact.reason === "opted_out") return { ...base, nextStep: "none", note: "Nothing to send: they opted out." };
    if (!contact.allowed && contact.reason === "no_consent") return { ...base, nextStep: "none", note: "Nothing to send: no consent on file." };
    if (!lead.answers.email?.trim()) return { ...base, nextStep: "call", note: "Call them: no email address on file." };
    // Decided here, because an approved approval-only item is not checked against the stage at send time.
    if (!followUpsAllowed(leadContext(db, lead).stage, "nurture")) return { ...base, nextStep: "call", note: "Call them: emails stop at this loan stage." };

    const scheduled = (why: string): PlannedPick => ({ ...base, nextStep: "none", note: `Follow-ups already scheduled: ${why}.` });
    if (mine.some((item) => IN_HAND.has(item.status))) return scheduled("a message for them is already waiting");
    const weekAgo = nowMs - DRAFT_COOLDOWN_DAYS * DAY_MS;
    const jobs = db.followUps.filter((job) => job.borrowerLeadId === lead.id);
    if (mine.some((item) => item.status === "sent" && within(item.sentAt, weekAgo, nowMs)) || jobs.some((job) => job.status === "sent" && within(job.sentAt, weekAgo, nowMs))) {
      return scheduled("Cerebro emailed them in the last week");
    }
    if (jobs.some((job) => (job.status === "pending" || job.status === "sending") && within(job.scheduledAt, 0, nowMs + DRAFT_COOLDOWN_DAYS * DAY_MS))) {
      return scheduled("an email to them goes out this week");
    }
    if (mine.some((item) => item.kind === "lead_pick_draft" && within(item.createdAt, weekAgo, nowMs))) return scheduled("Cerebro drafted for them in the last week");

    if (draftsToday >= MAX_DRAFTS_PER_DAY) return { ...base, nextStep: "call", note: "Call them: today's five drafts are already written." };
    const draft = leadPickDraft(lead, officer, signal?.type);
    if (checkMarketingCompliance({ fields: { message: `${draft.subject}\n${draft.body}` }, nmlsId: officer.nmlsId }).length > 0) {
      return { ...base, nextStep: "call", note: "Call them: no email was drafted." };
    }
    draftsToday += 1;
    return { ...base, nextStep: "draft", note: "An email draft is waiting for your approval.", draft };
  });

  return { leadsLooked, picks };
}

function isPaid(db: Pick<DbShape, "revenueSubscriptions">, officerId: string, now: Date): boolean {
  return db.revenueSubscriptions.some((sub) => sub.ownerLoId === officerId && isLiveSubscription(sub, now.getTime()));
}

/**
 * Runs the lead agent for one officer and saves the record. Picking, queueing the drafts and
 * saving happen in one locked write, so two timers firing together cannot both draft.
 *
 * Returns nothing when the setting is off, the officer is unknown, a demo account or not on a
 * live paid plan, or (for the daily run) when today's run already happened.
 */
export function runLeadAgentForOfficer(officerId: string, now: Date = new Date(), trigger: LeadAgentRunRecord["trigger"] = "daily"): LeadAgentRunRecord | undefined {
  if (!leadAgentEnabled()) return undefined;
  let saved: LeadAgentRunRecord | undefined;
  writeDb((db) => {
    const officer = db.loanOfficers.find((item) => item.id === officerId);
    if (!officer || isDemoOfficer(officer) || !isPaid(db, officer.id, now)) return;
    const ranOn = localDay(now, officerTimeZone(officer));
    if (trigger === "daily" && db.leadAgentRuns.some((item) => item.officerId === officer.id && item.ranOn === ranOn && item.trigger === "daily")) return;

    const plan = planLeadRun(db, officer, now);
    const stamp = now.toISOString();
    const picks = plan.picks.map(({ draft, ...pick }): LeadAgentPick => {
      if (!draft) return pick;
      const action: CerebroQueuedActionRecord = {
        id: generateId("cba"),
        createdAt: stamp,
        updatedAt: stamp,
        loId: officer.id,
        borrowerLeadId: pick.leadId,
        kind: "lead_pick_draft",
        status: "awaiting_approval",
        channel: "email",
        subject: draft.subject,
        body: draft.body,
        source: "follow_up_run",
        // Shown to the officer above the draft on the approvals page.
        holdReason: `Cerebro's pick: ${pick.reason}`,
      };
      db.cerebroActions.push(action);
      return { ...pick, actionId: action.id };
    });

    saved = {
      id: generateId("lar"),
      officerId: officer.id,
      ranOn,
      createdAt: stamp,
      trigger,
      scoreKind: "rule_based",
      leadsLooked: plan.leadsLooked,
      picks,
      draftsQueued: picks.filter((pick) => pick.nextStep === "draft").length,
    };
    db.leadAgentRuns.push(saved);
    const mine = db.leadAgentRuns.filter((item) => item.officerId === officer.id);
    if (mine.length > MAX_RUNS_KEPT_PER_OFFICER) {
      const drop = new Set(mine.slice(0, mine.length - MAX_RUNS_KEPT_PER_OFFICER).map((item) => item.id));
      db.leadAgentRuns = db.leadAgentRuns.filter((item) => !drop.has(item.id));
    }
  });
  return saved;
}

/**
 * The daily run for every paid officer who has not had one today, between 7 and 11 AM their
 * time. Called at the start of the morning catch-up pass, so an officer's catch-up email never
 * goes out before their picks are made. Returns how many officers were run.
 */
export function runDueLeadRuns(now: Date = new Date()): number {
  if (!leadAgentEnabled()) return 0;
  const db = readDb();
  let ran = 0;
  for (const officer of db.loanOfficers) {
    try {
      if (isDemoOfficer(officer) || !isPaid(db, officer.id, now)) continue;
      const hour = localHour(now, officerTimeZone(officer));
      if (hour < RUN_FIRST_HOUR || hour >= RUN_LAST_HOUR) continue;
      if (runLeadAgentForOfficer(officer.id, now, "daily")) ran += 1;
    } catch (error) {
      console.error("[lead-agent] daily run failed for one officer", error instanceof Error ? error.message : error);
    }
  }
  return ran;
}

/** The officer's latest run today (their local day), if there was one. */
export function todaysLeadRun(db: Pick<DbShape, "leadAgentRuns">, officer: LoanOfficerRecord, now: Date = new Date()): LeadAgentRunRecord | undefined {
  const today = localDay(now, officerTimeZone(officer));
  return db.leadAgentRuns.filter((item) => item.officerId === officer.id && item.ranOn === today).at(-1);
}

export interface LeadRunView {
  id: string;
  createdAt: string;
  /** One line for the list, e.g. "3 picks, 2 drafts for your approval, from 14 borrowers (rule-based score)". */
  summary: string;
  picks: Array<{ borrower: string; reason: string; note: string }>;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * An officer's own lead runs for the Activity page, newest first, with first names only.
 * Empty while the setting is off.
 */
export function leadRunsViewFor(db: Pick<DbShape, "leadAgentRuns" | "borrowerLeads">, officer: Pick<LoanOfficerRecord, "id">, limit: number): LeadRunView[] {
  if (!leadAgentEnabled()) return [];
  const firstName = new Map(db.borrowerLeads.filter((lead) => lead.assignedLoId === officer.id).map((lead) => [lead.id, lead.answers?.name?.trim().split(/\s+/)[0] || "A borrower"]));
  return db.leadAgentRuns
    .filter((item) => item.officerId === officer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      createdAt: item.createdAt,
      summary: [
        plural(item.picks.length, "pick"),
        item.draftsQueued ? `${plural(item.draftsQueued, "draft")} for your approval` : "no new drafts",
        `from ${plural(item.leadsLooked, "borrower")} (${item.scoreKind === "learned" ? "learned score" : "rule-based score"})`,
      ].join(", "),
      picks: item.picks.map((pick) => ({ borrower: firstName.get(pick.leadId) ?? "A borrower", reason: pick.reason, note: pick.note })),
    }));
}
