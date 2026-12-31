import { DEFAULT_TIME_ZONE } from "./appointments";
import { HOUSE_OFFICER_ID } from "./crm";
import { readDb, writeDb } from "./db";
import { handoffCard, type HandoffCard } from "./handoff/handoff-card";
import { generateId } from "./id";
import { inContractEmailsOn, inContractJobsFor, partnerOffersOn, statusUpdateJobFor } from "./in-contract-emails";
import { loanTypeLabel } from "./lead-feed";
import { cleanReviewUrl, reviewRequestFor } from "./review-requests";
import {
  followUpDue,
  isInContractStage,
  isLoanStage,
  LOAN_STAGES,
  loanStageOf,
  parseFollowUpDate,
  todayIn,
  type FollowUpDue,
  type LoanStage,
} from "./loan-stage";
import { emitStageChange } from "./events/app-events";
import { leadContext } from "./lead-agent/context";
import { resumeLeadOutreach } from "./outreach-pause";
import { scrubSensitive } from "./sensitive-data";
import type { CrmLeadRecord, LoanOfficerRecord } from "./types";

/**
 * The loan officer's borrower tracker on /dashboard/borrowers: every borrower routed to them,
 * the loan stage each one is at, a short note and an optional follow-up day.
 *
 * Nothing to set up: every lead routed to the officer shows here on its own, starting at
 * New lead. Stage, note and follow-up day are stored on the lead's CRM lead record, through
 * the same store every other lead change goes through (readDb/writeDb in src/lib/db.ts).
 */

export const MAX_OFFICER_NOTE = 500;
const MAX_ROWS = 300;

export interface TrackerViewer {
  /** Signed-in account id (session.sub). */
  userId: string;
  email?: string;
  isAdmin?: boolean;
}

export interface TrackedBorrower {
  leadId: string;
  name: string;
  phone?: string;
  email?: string;
  loanType: string;
  zip?: string;
  receivedAt: string;
  stage: LoanStage;
  note: string;
  followUpOn?: string;
  due?: FollowUpDue;
  /** Set while Cerebro's follow-ups are paused because the borrower may have asked us to stop. */
  outreachPausedAt?: string;
  /** What the borrower told us, in one place for the first call. */
  handoff: HandoffCard;
}

export interface TrackerSettings {
  /** False until the officer's profile exists; the switches can't be saved before that. */
  canChange: boolean;
  inContractEmails: boolean;
  partnerOffers: boolean;
  /** Cerebro's morning catch-up email (src/lib/officer-recap.ts). */
  dailyRecap: boolean;
  /** The officer's review page; "" when not set. Closing a loan drafts a review request with it. */
  reviewUrl: string;
}

export interface TrackerView {
  today: string;
  settings: TrackerSettings;
  borrowers: TrackedBorrower[];
  counts: Record<LoanStage, number>;
  /** Follow-ups due today or already past their day, on leads still open (not Closed or Lost). */
  dueNow: number;
}

/** The officer ids whose leads this viewer may see and change. An admin also gets the house book. */
export function trackerOfficerIds(viewer: TrackerViewer): Set<string> {
  const ids = new Set<string>([viewer.userId]);
  const email = viewer.email?.trim().toLowerCase();
  if (email) {
    for (const officer of readDb().loanOfficers) {
      if (officer.email.trim().toLowerCase() === email) ids.add(officer.id);
    }
  }
  if (viewer.isAdmin) ids.add(HOUSE_OFFICER_ID);
  return ids;
}

function officerTimeZone(officers: LoanOfficerRecord[], ids: Set<string>): string {
  return officers.find((officer) => ids.has(officer.id) && officer.calendarTimeZone)?.calendarTimeZone ?? DEFAULT_TIME_ZONE;
}

function emptyCounts(): Record<LoanStage, number> {
  return Object.fromEntries(LOAN_STAGES.map((stage) => [stage, 0])) as Record<LoanStage, number>;
}

const OPEN = (stage: LoanStage) => stage !== "closed" && stage !== "lost";

/** `maxRows` limits the list a page shows. Finding a borrower to change must look at all of them. */
export function trackerViewFor(viewer: TrackerViewer, now: Date = new Date(), maxRows: number = MAX_ROWS): TrackerView {
  const db = readDb();
  const ids = trackerOfficerIds(viewer);
  const today = todayIn(officerTimeZone(db.loanOfficers, ids), now);
  const crmByLead = new Map(db.crmLeads.map((crm) => [crm.borrowerLeadId, crm]));
  const leadById = new Map(db.borrowerLeads.map((lead) => [lead.id, lead]));
  const counts = emptyCounts();
  let dueNow = 0;

  const borrowers = db.borrowerLeads
    .filter((lead) => ids.has(lead.assignedLoId))
    .map((lead): Omit<TrackedBorrower, "handoff"> => {
      const crm = crmByLead.get(lead.id);
      const stage = loanStageOf(crm?.status);
      const due = OPEN(stage) ? followUpDue(crm?.followUpOn, today) : undefined;
      counts[stage] += 1;
      if (due === "today" || due === "overdue") dueNow += 1;
      return {
        leadId: lead.id,
        name: lead.answers.name?.trim() || "Borrower",
        phone: lead.answers.phone?.trim() || undefined,
        email: lead.answers.email?.trim() || undefined,
        loanType: loanTypeLabel(lead),
        zip: lead.answers.zip?.trim() || undefined,
        receivedAt: lead.createdAt,
        stage,
        note: crm?.officerNote ?? "",
        followUpOn: crm?.followUpOn,
        due,
        ...(lead.outreachPausedAt ? { outreachPausedAt: lead.outreachPausedAt } : {}),
      };
    })
    .sort(trackerOrder)
    .slice(0, maxRows)
    // Only for the rows shown: each card reads the borrower's chat and appointments.
    .map((row) => ({ ...row, handoff: handoffCard(leadContext(db, leadById.get(row.leadId)!), now) }));

  return { today, settings: settingsFor(db.loanOfficers, ids), borrowers, counts, dueNow };
}

/** The officer records the viewer owns (an admin's house book included). */
function ownOfficers(officers: LoanOfficerRecord[], ids: Set<string>): LoanOfficerRecord[] {
  return officers.filter((officer) => ids.has(officer.id));
}

function settingsFor(officers: LoanOfficerRecord[], ids: Set<string>): TrackerSettings {
  const own = ownOfficers(officers, ids);
  // The signed-in officer's own record decides what the switches show.
  const primary = own.find((officer) => officer.id !== HOUSE_OFFICER_ID) ?? own[0];
  return {
    canChange: own.length > 0,
    inContractEmails: inContractEmailsOn(primary),
    partnerOffers: partnerOffersOn(primary),
    dailyRecap: primary?.dailyRecap !== false,
    reviewUrl: primary?.reviewUrl ?? "",
  };
}

export type TrackerSettingsResult = { ok: true; settings: TrackerSettings } | { ok: false; code: "INVALID" | "NO_PROFILE"; error: string };

/** Turns the officer's in-contract emails, partner line or morning catch-up on or off, on every officer record they own. */
export function updateTrackerSettings(
  viewer: TrackerViewer,
  change: { inContractEmails?: unknown; partnerOffers?: unknown; dailyRecap?: unknown; reviewUrl?: unknown },
): TrackerSettingsResult {
  const { inContractEmails, partnerOffers, dailyRecap } = change;
  const reviewUrl = change.reviewUrl === undefined ? undefined : cleanReviewUrl(change.reviewUrl);
  if (change.reviewUrl !== undefined && reviewUrl === undefined) {
    return { ok: false, code: "INVALID", error: "Paste the full link to your review page, starting with https://." };
  }
  if (inContractEmails !== undefined && typeof inContractEmails !== "boolean") return { ok: false, code: "INVALID", error: "Pick on or off." };
  if (partnerOffers !== undefined && typeof partnerOffers !== "boolean") return { ok: false, code: "INVALID", error: "Pick on or off." };
  if (dailyRecap !== undefined && typeof dailyRecap !== "boolean") return { ok: false, code: "INVALID", error: "Pick on or off." };
  if (inContractEmails === undefined && partnerOffers === undefined && dailyRecap === undefined && reviewUrl === undefined) return { ok: false, code: "INVALID", error: "Nothing to change." };
  const ids = trackerOfficerIds(viewer);
  let found = false;
  writeDb((db) => {
    for (const officer of ownOfficers(db.loanOfficers, ids)) {
      found = true;
      if (typeof inContractEmails === "boolean") officer.inContractEmails = inContractEmails;
      if (typeof partnerOffers === "boolean") officer.partnerOffers = partnerOffers;
      if (typeof dailyRecap === "boolean") officer.dailyRecap = dailyRecap;
      if (reviewUrl === null) delete officer.reviewUrl;
      else if (reviewUrl) officer.reviewUrl = reviewUrl;
    }
  });
  if (!found) return { ok: false, code: "NO_PROFILE", error: "Finish your loan officer profile first." };
  return { ok: true, settings: settingsFor(readDb().loanOfficers, ids) };
}

const DUE_RANK: Record<FollowUpDue, number> = { overdue: 0, today: 1, later: 2 };

type TrackerRow = Omit<TrackedBorrower, "handoff">;

/** Due follow-ups first (overdue, then today), then open loans newest first, then Closed and Lost. */
function trackerOrder(a: TrackerRow, b: TrackerRow): number {
  const rank = (row: TrackerRow) => (row.due ? DUE_RANK[row.due] : OPEN(row.stage) ? 3 : 4);
  const byRank = rank(a) - rank(b);
  if (byRank !== 0) return byRank;
  if (a.due === "later" && b.due === "later" && a.followUpOn !== b.followUpOn) return (a.followUpOn ?? "") < (b.followUpOn ?? "") ? -1 : 1;
  return Date.parse(b.receivedAt) - Date.parse(a.receivedAt);
}

export interface TrackerUpdate {
  leadId: string;
  stage?: unknown;
  note?: unknown;
  /** YYYY-MM-DD, or "" / null to clear it. */
  followUpOn?: unknown;
  /** True to let Cerebro's follow-ups go out again after the officer read an unclear message. */
  resumeOutreach?: unknown;
}

export type TrackerUpdateResult =
  | { ok: true; borrower: Pick<TrackedBorrower, "leadId" | "stage" | "note" | "followUpOn" | "outreachPausedAt"> }
  | { ok: false; code: "INVALID" | "NOT_FOUND"; error: string };

/** Cleans a typed note: no control characters, trimmed, at most MAX_OFFICER_NOTE characters. */
function cleanNote(value: string): string {
  return scrubSensitive(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, MAX_OFFICER_NOTE);
}

/**
 * Changes one borrower's stage, note or follow-up day. Only a lead routed to one of the
 * viewer's officer ids can be changed; anything else reads as not found, so one officer can't
 * learn about another's leads.
 */
export function updateTrackedBorrower(viewer: TrackerViewer, update: TrackerUpdate, now: Date = new Date()): TrackerUpdateResult {
  const leadId = typeof update.leadId === "string" ? update.leadId.slice(0, 120) : "";
  if (!leadId) return { ok: false, code: "INVALID", error: "Pick a borrower." };
  if (update.stage !== undefined && !isLoanStage(update.stage)) return { ok: false, code: "INVALID", error: "Pick one of the stages." };
  if (update.note !== undefined && typeof update.note !== "string") return { ok: false, code: "INVALID", error: "The note must be text." };
  if (typeof update.note === "string" && update.note.length > MAX_OFFICER_NOTE * 2) {
    return { ok: false, code: "INVALID", error: `Keep the note under ${MAX_OFFICER_NOTE} characters.` };
  }
  let followUpOn: string | null | undefined;
  if (update.followUpOn === null || update.followUpOn === "") followUpOn = null;
  else if (update.followUpOn !== undefined) {
    followUpOn = parseFollowUpDate(update.followUpOn) ?? undefined;
    if (!followUpOn) return { ok: false, code: "INVALID", error: "Pick a follow-up date from the calendar." };
  }
  if (update.stage === undefined && update.note === undefined && followUpOn === undefined && update.resumeOutreach !== true) {
    return { ok: false, code: "INVALID", error: "Nothing to change." };
  }

  const ids = trackerOfficerIds(viewer);
  let result: TrackerUpdateResult = { ok: false, code: "NOT_FOUND", error: "That borrower isn't in your list." };
  const moved: { change?: Parameters<typeof emitStageChange>[0] } = {};
  writeDb((db) => {
    const lead = db.borrowerLeads.find((item) => item.id === leadId);
    if (!lead || !ids.has(lead.assignedLoId)) return;
    let crm = db.crmLeads.find((item) => item.borrowerLeadId === lead.id);
    if (!crm) {
      const created: CrmLeadRecord = {
        id: generateId("crm"),
        createdAt: now.toISOString(),
        borrowerLeadId: lead.id,
        funnelSource: lead.funnelSource,
        assignedLoId: lead.assignedLoId,
        status: "new_lead",
        notes: [],
        qualificationSnapshot: lead.qualification,
      };
      db.crmLeads.push(created);
      crm = created;
    }
    if (isLoanStage(update.stage) && loanStageOf(crm.status) !== update.stage) {
      const wasInContract = isInContractStage(loanStageOf(crm.status));
      moved.change = { leadId: lead.id, loId: lead.assignedLoId, from: loanStageOf(crm.status), to: update.stage, zip: lead.answers?.zip, via: "officer" };
      crm.status = update.stage;
      crm.stageUpdatedAt = now.toISOString();
      delete crm.stageSetBy;
      // Entering contract queues the closing checklist and new-home emails, once per lead.
      const officer = db.loanOfficers.find((item) => item.id === lead.assignedLoId);
      if (!wasInContract && isInContractStage(update.stage)) {
        db.followUps.push(...inContractJobsFor(lead, officer, db.followUps, now));
      }
      // Processing, Underwriting and Clear to close each send the borrower one status note.
      db.followUps.push(...statusUpdateJobFor(lead, officer, update.stage, db.followUps, now));
      // Closing drafts a review request for the officer to approve (never sent on its own).
      if (update.stage === "closed") {
        const draft = reviewRequestFor(lead, officer, db.cerebroActions, now);
        if (draft) db.cerebroActions.push(draft);
      }
    }
    if (update.resumeOutreach === true && lead.outreachPausedAt) {
      resumeLeadOutreach(db, lead);
      crm.notes.push(`Loan officer read the message and resumed follow-ups on ${now.toISOString().slice(0, 10)}.`);
    }
    if (typeof update.note === "string") {
      const note = cleanNote(update.note);
      if (note) crm.officerNote = note;
      else delete crm.officerNote;
    }
    if (followUpOn === null) {
      delete crm.followUpOn;
      delete crm.followUpSetAt;
    } else if (followUpOn && followUpOn !== crm.followUpOn) {
      crm.followUpOn = followUpOn;
      crm.followUpSetAt = now.toISOString();
    }
    result = {
      ok: true,
      borrower: { leadId: lead.id, stage: loanStageOf(crm.status), note: crm.officerNote ?? "", followUpOn: crm.followUpOn, outreachPausedAt: lead.outreachPausedAt },
    };
  });
  // After the write, never inside it: an event is recorded only for a stage that was saved.
  if (moved.change) emitStageChange(moved.change);
  return result;
}
