import { officerTimeZone } from "@/lib/appointments";
import { trackerOfficerIds, updateTrackedBorrower, type TrackerViewer } from "@/lib/borrower-tracker";
import { isMarketingDraft, officerForEmail, QUEUE_KIND_LABEL, queueViewFor, type QueueItem } from "@/lib/cerebro-queue";
import { withMarketingDisclosures } from "@/lib/compliance/guardrails";
import { canContact } from "@/lib/consent";
import { readDb } from "@/lib/db";
import { resolveEntitlement } from "@/lib/entitlements";
import { officerForViewer } from "@/lib/google-calendar";
import { loanTypeLabel } from "@/lib/lead-feed";
import { listLiveChats } from "@/lib/live-chat";
import { buildListingPacks, packFactsForUser } from "@/lib/listing-packs";
import { LISTING_SITES, normalizeDoneIds, readLocalListings } from "@/lib/local-listings";
import { isInContractStage, LOAN_STAGE_LABEL, loanStageOf, todayIn, type LoanStage } from "@/lib/loan-stage";
import { localDay } from "@/lib/officer-local-time";
import { isPaidMove, isSnoozed, payMoves, progressRecordFor, snoozeMove, weekOf, type PaidMove, type PayResult } from "@/lib/progress";
import { declineSocialPlan, hasSocialPlan, signerForUser, socialPlanRecordFor, socialPostDue, socialPostsThatPay } from "@/lib/social-plan";
import { setupPath, type SetupPath, type SetupViewer } from "@/lib/setup-path";
import type { SessionPayload } from "@/lib/session";
import { isSelfLead, isTestLead } from "@/lib/test-leads";
import type { LoanOfficerRecord, OfficerProgressRecord } from "@/lib/types";
import { weeklyCopyFor } from "@/lib/weekly-copy";

/**
 * "Moves": the only things the dashboard asks a loan officer to do. Cerebro does the rest in the
 * background and turns what is left into one small move at a time, already prepared, so each one
 * is a tap or two instead of a page to work through.
 *
 * The list is worked out fresh from the officer's own records every time, so finishing something
 * anywhere (on a page, in the chat, on a phone) takes it off here too. Nothing in this file sends
 * a message: approving a draft goes through src/lib/cerebro-queue.ts and the sender's own consent
 * and compliance checks, as before.
 */

export const MOVE_POINTS = {
  queue: 10,
  request: 20,
  call: 15,
  stage: 10,
  setup: 25,
  listing: 25,
  post: 15,
} as const;

/** A loan in contract with no stage change for this long gets a one-tap check. */
export const STAGE_CHECK_DAYS = 7;
/** A new borrower stays on the call list this long. */
const NEW_LEAD_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
/** After a call, when Cerebro brings the borrower back. */
export const AFTER_TALK_DAYS = 7;
export const AFTER_NO_ANSWER_DAYS = 2;

interface MoveBase {
  key: string;
  title: string;
  why: string;
  points: number;
  /** What Cerebro already did for this move. */
  prepared?: string;
}

export type Move =
  | (MoveBase & {
      kind: "approve";
      actionId: string;
      version: string;
      subject?: string;
      body: string;
      /** True when approving makes Cerebro send it. */
      cerebroSends: boolean;
      /** Copy for the officer to post or send themselves. */
      marketing: boolean;
      /** The button that says the officer did their part, when Cerebro doesn't send it. */
      doneLabel: string;
      note?: string;
    })
  | (MoveBase & { kind: "call"; leadId: string; phone: string })
  | (MoveBase & { kind: "stage"; leadId: string; stageLabel: string; nextLabel: string })
  | (MoveBase & { kind: "post"; body: string })
  | (MoveBase & { kind: "review_link" })
  | (MoveBase & { kind: "link"; href: string; button: string; minutes?: number; /** Can be turned down for good. */ optional?: boolean });

export interface MoveList {
  moves: Move[];
  /** Moves put off with "Not now" that are still open. */
  snoozed: number;
  setup: SetupPath;
}

const NEXT_STAGE: Partial<Record<LoanStage, LoanStage>> = {
  application: "processing",
  processing: "underwriting",
  underwriting: "clear_to_close",
  clear_to_close: "closed",
};

const firstName = (name: string | undefined) => name?.trim().split(/\s+/)[0] || "this borrower";

function daysAgo(iso: string, now: Date): string {
  const days = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / DAY_MS));
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

const REQUEST_KINDS = new Set(["callback_request", "prequal_request"]);

function approveMove(item: QueueItem): Move {
  const marketing = isMarketingDraft({ kind: item.kind });
  const request = REQUEST_KINDS.has(item.kind);
  const who = firstName(item.borrower);
  const title = marketing
    ? item.kind === "marketing_email_draft"
      ? "Send this week's email to past prospects"
      : "Share this week's social post"
    : request
      ? item.kind === "callback_request"
        ? `${who} asked for a call back`
        : `${who} asked about getting prequalified`
      : `${QUEUE_KIND_LABEL[item.kind]} for ${who}`;
  return {
    kind: "approve",
    key: `queue:${item.id}`,
    title,
    why: marketing
      ? "Copy it, share it, done."
      : request
        ? item.preferredWindow
          ? `Best time to reach them: ${item.preferredWindow}.`
          : "They're waiting to hear from you."
        : (item.pickReason ?? (item.cerebroSends ? "Read it, change anything you like, and Cerebro sends it." : "Read it, change anything you like, then send it yourself.")),
    prepared: marketing ? "Cerebro wrote it" : request ? "Cerebro wrote what to say" : "Cerebro wrote it",
    points: request ? MOVE_POINTS.request : MOVE_POINTS.queue,
    actionId: item.id,
    version: item.version,
    subject: item.subject,
    body: item.body,
    cerebroSends: item.cerebroSends,
    marketing,
    doneLabel: item.kind === "callback_request" ? "Done, I called" : item.kind === "social_post_draft" ? "Done, I shared it" : "Done, I sent it",
    note: item.needsYou,
  };
}

/** Loan type and timing in a few words: what to know before dialing. */
function callBrief(lead: { answers: { timeline?: string; zip?: string } } & Parameters<typeof loanTypeLabel>[0], note?: string): string {
  const parts = [loanTypeLabel(lead)];
  const timeline = lead.answers.timeline?.trim();
  if (timeline) parts.push(`timing: ${timeline.slice(0, 40)}`);
  if (note) parts.push(`your note: ${note.length > 120 ? `${note.slice(0, 117)}...` : note}`);
  return parts.join(" · ");
}

function borrowerMoves(viewer: TrackerViewer, busyLeads: ReadonlySet<string>, handledAt: ReadonlyMap<string, string>, now: Date): { calls: Move[]; newLeads: Move[]; stages: Move[] } {
  const db = readDb();
  const ids = trackerOfficerIds(viewer);
  const officers = new Map(db.loanOfficers.filter((officer) => ids.has(officer.id)).map((officer) => [officer.id, officer]));
  const crmByLead = new Map(db.crmLeads.map((crm) => [crm.borrowerLeadId, crm]));
  const upcoming = new Set(
    db.appointments.filter((item) => item.status !== "cancelled" && Date.parse(item.end) > now.getTime()).map((item) => item.borrowerLeadId),
  );
  const calls: Move[] = [];
  const newLeads: Move[] = [];
  const stages: Move[] = [];

  for (const lead of [...db.borrowerLeads].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    if (!ids.has(lead.assignedLoId) || isTestLead(lead)) continue;
    const officer = officers.get(lead.assignedLoId);
    if (officer && isSelfLead(lead, officer)) continue;
    const crm = crmByLead.get(lead.id);
    const stage = loanStageOf(crm?.status);
    if (stage === "closed" || stage === "lost") continue;
    const zone = officer ? officerTimeZone(officer) : undefined;
    const today = todayIn(zone ?? "America/Los_Angeles", now);
    const who = firstName(lead.answers.name);
    const phone = lead.answers.phone?.trim();
    const due = Boolean(crm?.followUpOn && crm.followUpOn <= today);

    if (isInContractStage(stage) && !crm?.crmUpdatedAt && crm?.stageUpdatedAt && now.getTime() - Date.parse(crm.stageUpdatedAt) >= STAGE_CHECK_DAYS * DAY_MS) {
      const next = NEXT_STAGE[stage];
      if (next) {
        stages.push({
          kind: "stage",
          key: `stage:${lead.id}:${stage}:${weekOf(now, zone ?? "America/Los_Angeles")}`,
          title: `Is ${who}'s loan still at ${LOAN_STAGE_LABEL[stage]}?`,
          why: next === "closed" ? "One tap keeps your list right." : "One tap keeps your list right. If it moved, Cerebro updates the borrower by email.",
          points: MOVE_POINTS.stage,
          leadId: lead.id,
          stageLabel: LOAN_STAGE_LABEL[stage],
          nextLabel: LOAN_STAGE_LABEL[next],
        });
      }
    }

    // A message to them is already waiting for an OK, or a call is on the calendar: no second ask.
    if (!phone || busyLeads.has(lead.id) || upcoming.has(lead.id)) continue;
    // They just approved a message to them, unless they picked this follow-up day after that.
    const handled = handledAt.get(lead.id);
    if (handled && !(due && (crm?.followUpSetAt ?? "") > handled)) continue;
    const contact = canContact({ db, borrowerLeadId: lead.id, channel: "call", legacyConsent: lead.answers.contactConsent === true, now });
    if (!contact.allowed && contact.reason !== "quiet_hours") continue;
    if (due) {
      calls.push({
        kind: "call",
        key: `call:${lead.id}:${crm!.followUpOn}`,
        title: `Call ${who}`,
        why: `You wanted to follow up ${crm!.followUpOn === today ? "today" : "by now"}. ${callBrief(lead, crm?.officerNote)}`,
        prepared: "Cerebro sets the next follow-up for you",
        points: MOVE_POINTS.call,
        leadId: lead.id,
        phone,
      });
    } else if (stage === "new_lead" && !crm?.followUpOn && now.getTime() - Date.parse(lead.createdAt) <= NEW_LEAD_DAYS * DAY_MS) {
      newLeads.push({
        kind: "call",
        key: `call:${lead.id}:new`,
        title: `Say hello to ${who}`,
        why: `Came in ${daysAgo(lead.createdAt, now)}. ${callBrief(lead)}`,
        prepared: "Cerebro sets the next follow-up for you",
        points: MOVE_POINTS.call,
        leadId: lead.id,
        phone,
      });
    }
  }
  return { calls, newLeads, stages };
}

/** This week's Google post with the officer's own disclosure lines, or null until their profile is saved. */
export function weeklyGooglePost(userId: string, now: Date): { topic: string; body: string } | null {
  const officer = signerForUser(userId);
  if (!officer) return null;
  const copy = weeklyCopyFor(userId, now);
  return { topic: copy.topic, body: withMarketingDisclosures(copy.google, officer, "social_caption").text };
}

export type MoveViewer = SetupViewer;

export function moveViewerFor(session: SessionPayload): MoveViewer {
  return { sub: session.sub, email: session.email ?? "", role: session.role, status: resolveEntitlement(session).status };
}

const trackerViewer = (viewer: MoveViewer): TrackerViewer => ({ userId: viewer.sub, email: viewer.email, isAdmin: viewer.role === "admin" });

export function timeZoneFor(viewer: MoveViewer): string {
  return officerTimeZone(officerForViewer(viewer) ?? ({} as LoanOfficerRecord));
}

/** The social media coach: set it up once, then one prepared post at a time (src/lib/social-plan.ts). */
function socialMovesFor(viewer: MoveViewer, now: Date, timeZone: string): Move[] {
  const record = socialPlanRecordFor(viewer.sub);
  if (record?.declined) return [];
  if (!hasSocialPlan(record)) {
    return [
      {
        kind: "link",
        key: "social:setup",
        title: "Start posting on social media",
        why: "Answer three quick questions and Cerebro hands you posts that are ready to go.",
        prepared: "Cerebro wrote your first posts",
        points: MOVE_POINTS.setup,
        href: "/dashboard/social",
        button: "Start posting",
        minutes: 1,
        optional: true,
      },
    ];
  }
  const post = socialPostDue(viewer, now, timeZone);
  if (!post) return [];
  return [
    {
      kind: "link",
      key: `social:${post.key}`,
      title: `Share a post: ${post.title}`,
      why: post.detail?.versions.some((version) => version.hasBlanks) ? "Fill in the blanks, copy it and post it." : "Copy it, add a photo and post it.",
      prepared: "Cerebro wrote it",
      points: MOVE_POINTS.post,
      href: "/dashboard/social",
      button: "Open my post",
      minutes: 3,
    },
  ];
}

/**
 * Every move open for this officer right now, most pressing first: borrowers who are waiting, then
 * the officer's own setup, then drafts and calls, then keeping loans current, then marketing.
 */
export function movesFor(viewer: MoveViewer, now: Date = new Date()): MoveList {
  const db = readDb();
  const record = progressRecordFor(viewer.sub, db);
  const timeZone = timeZoneFor(viewer);
  const setup = setupPath(viewer);
  const profileDone = setup.steps.find((step) => step.id === "profile")!.done;
  const officer = officerForEmail(viewer.email);
  const queue = officer ? queueViewFor(officer, now).waiting : [];
  const approvals = queue.map(approveMove);
  const requests = approvals.filter((move) => move.points === MOVE_POINTS.request);
  const marketing = approvals.filter((move) => move.kind === "approve" && move.marketing);
  const drafts = approvals.filter((move) => !requests.includes(move) && !marketing.includes(move));
  const waitingIds = new Set(queue.map((item) => item.id));
  const busyLeads = new Set(db.cerebroActions.filter((action) => waitingIds.has(action.id)).map((action) => action.borrowerLeadId));
  // Approved in the last two days: being sent, or the officer just handled it.
  const handledAt = new Map<string, string>();
  for (const action of db.cerebroActions) {
    if (!action.approvedAt || now.getTime() - Date.parse(action.approvedAt) >= 2 * DAY_MS) continue;
    if (action.approvedAt > (handledAt.get(action.borrowerLeadId) ?? "")) handledAt.set(action.borrowerLeadId, action.approvedAt);
  }
  const borrowers = borrowerMoves(trackerViewer(viewer), busyLeads, handledAt, now);

  const chats: Move[] = listLiveChats({ sub: viewer.sub, role: viewer.role } as Parameters<typeof listLiveChats>[0], now)
    .filter((chat) => chat.awaitingReply && chat.handledBy === "officer" && chat.status === "active")
    .map((chat) => ({
      kind: "link",
      key: `chat:${chat.sessionId}:${chat.messageCount}`,
      title: `${chat.borrowerLabel} is waiting for your reply`,
      why: "You took this chat over from Cerebro. Answer them, or hand it back.",
      points: MOVE_POINTS.request,
      href: "/portal/live-chats",
      button: "Open the chat",
    }));

  const setupMoves: Move[] = setup.steps
    .filter((step) => !step.done)
    .map((step) =>
      step.id === "reviews"
        ? { kind: "review_link", key: "setup:reviews", title: step.title, why: step.why, points: MOVE_POINTS.setup }
        : {
            kind: "link",
            key: `setup:${step.id}`,
            title: step.title,
            why: step.why,
            ...(step.id === "google" ? { prepared: "Cerebro filled in the answers" } : {}),
            points: MOVE_POINTS.setup,
            href: step.href,
            button: step.button,
            minutes: step.minutes,
          },
    );
  // The review link is found on a Google listing, so it isn't asked for before there is one.
  const googleDone = setup.steps.find((step) => step.id === "google")!.done;
  const openSetup = setupMoves.filter((move) => move.key !== "setup:reviews" || googleDone);

  const listingRecord = readLocalListings(viewer.sub);
  const facts = googleDone ? packFactsForUser(viewer.sub, listingRecord) : null;
  const listingMoves: Move[] = facts
    ? buildListingPacks(facts, normalizeDoneIds(listingRecord?.done))
        .filter((pack) => !pack.done && !pack.optional)
        .map((pack) => ({
          kind: "link",
          key: `listing:${pack.siteId}`,
          title: `Get listed on ${pack.siteName}`,
          why: pack.cerebroNote ?? "You sign in, paste the answers and enter the code they send.",
          prepared: "Cerebro filled in the answers",
          points: MOVE_POINTS.listing,
          href: "/dashboard/listings",
          button: "Open my answers",
          minutes: pack.minutes,
        }))
    : [];

  const post = profileDone ? weeklyGooglePost(viewer.sub, now) : null;
  const postMoves: Move[] = post
    ? [
        {
          kind: "post",
          key: `gpost:${weekOf(now, timeZone)}`,
          title: "Put this week's post on Google",
          why: `This week: ${post.topic}. Copy it into your Google Business Profile.`,
          prepared: "Cerebro wrote it",
          points: MOVE_POINTS.post,
          body: post.body,
        },
      ]
    : [];

  const socialMoves = profileDone ? socialMovesFor(viewer, now, timeZone) : [];
  const paying = viewer.role === "admin" || viewer.status === "active" || viewer.status === "trialing";

  const ordered: Move[] = [
    ...chats,
    ...requests,
    ...(profileDone ? [] : openSetup.slice(0, 1)),
    ...drafts,
    ...borrowers.calls,
    ...borrowers.newLeads,
    ...borrowers.stages,
    // A free account gets its quick win before it is asked to buy anything.
    ...(paying ? [] : socialMoves),
    ...(profileDone ? openSetup : []),
    ...(googleDone ? postMoves : []),
    ...(paying ? socialMoves : []),
    ...marketing,
    ...listingMoves,
  ];
  const open = ordered.filter((move) => !isPaidMove(record, move.key));
  const ready = open.filter((move) => !isSnoozed(record, move.key, now));
  // One listing at a time: seven at once is a chore list again.
  const firstListing = ready.find((move) => move.key.startsWith("listing:"));
  return {
    moves: ready.filter((move) => !move.key.startsWith("listing:") || move === firstListing),
    snoozed: open.length - ready.length,
    setup,
  };
}

/** Setup steps and listings that are done, whoever ticked them and wherever. Each pays once, for good. */
function finishedMilestones(viewer: MoveViewer, setup: SetupPath, record: OfficerProgressRecord | undefined): PaidMove[] {
  // Things finished before the game existed pay points, but don't count as this week's moves.
  const at = record ? undefined : new Date(0).toISOString();
  const done = normalizeDoneIds(readLocalListings(viewer.sub)?.done);
  return [
    ...setup.steps
      .filter((step) => step.done && step.id !== "google")
      .map((step) => ({ key: `setup:${step.id}`, points: MOVE_POINTS.setup, milestone: true, at })),
    ...done.map((id) => ({ key: `listing:${id}`, points: MOVE_POINTS.listing, milestone: true, at })),
    ...(hasSocialPlan(socialPlanRecordFor(viewer.sub)) ? [{ key: "social:setup", points: MOVE_POINTS.setup, milestone: true, at }] : []),
  ];
}

const DECISION_WINDOW_DAYS = 14;

/** Drafts the officer decided on in the last two weeks, here or in the Cerebro chat. */
function decidedDrafts(viewer: MoveViewer, now: Date): PaidMove[] {
  const officer = officerForEmail(viewer.email);
  if (!officer) return [];
  return readDb()
    .cerebroActions.filter((action) => action.loId === officer.id && action.decidedBy === officer.id && action.decidedAt && now.getTime() - Date.parse(action.decidedAt) <= DECISION_WINDOW_DAYS * DAY_MS)
    .map((action) => ({ key: `queue:${action.id}`, points: REQUEST_KINDS.has(action.kind) ? MOVE_POINTS.request : MOVE_POINTS.queue, at: action.decidedAt }));
}

/**
 * Social posts finished in the last two weeks, on the page or in the chat. Skipping pays the same as
 * posting, but only at the pace Today offers them, so tapping through a whole plan earns no more.
 */
function finishedSocialPosts(viewer: MoveViewer, now: Date, timeZone: string): PaidMove[] {
  return socialPostsThatPay(viewer.sub, timeZone)
    .filter(([, item]) => now.getTime() - Date.parse(item.at) <= DECISION_WINDOW_DAYS * DAY_MS)
    .map(([key, item]) => ({ key: `social:${key}`, points: MOVE_POINTS.post, at: item.at }));
}

export interface GameState extends MoveList {
  pay: PayResult;
}

/**
 * The officer's moves and progress, after paying for anything finished since last time. Safe to
 * call on every page load: it only writes when there is something new to pay.
 */
export function gameFor(viewer: MoveViewer, now: Date = new Date(), extra: readonly PaidMove[] = []): GameState {
  const timeZone = timeZoneFor(viewer);
  const record = progressRecordFor(viewer.sub);
  const setup = setupPath(viewer);
  const listingsDone = normalizeDoneIds(readLocalListings(viewer.sub)?.done).length === LISTING_SITES.length;
  const first = payMoves(viewer.sub, [...finishedMilestones(viewer, setup, record), ...decidedDrafts(viewer, now), ...finishedSocialPosts(viewer, now, timeZone), ...extra], { now, timeZone, allListingsDone: listingsDone });
  const list = movesFor(viewer, now);
  // Nothing open and nothing put off: that alone meets the week's goal.
  const cleared = list.moves.length === 0 && list.snoozed === 0;
  const second = cleared ? payMoves(viewer.sub, [], { now, timeZone, cleared, allListingsDone: listingsDone }) : null;
  return {
    ...list,
    pay: second
      ? { gained: first.gained, levelUp: first.levelUp, newBadges: [...first.newBadges, ...second.newBadges], goalMet: first.goalMet || second.goalMet, progress: second.progress }
      : first,
  };
}

export type MoveOutcome = "talked" | "no_answer" | "same_stage" | "next_stage" | "posted" | "not_now" | "not_for_me";
export const MOVE_OUTCOMES: readonly MoveOutcome[] = ["talked", "no_answer", "same_stage", "next_stage", "posted", "not_now", "not_for_me"];

export type FinishResult = { ok: true; state: GameState } | { ok: false; code: "NOT_FOUND" | "INVALID"; error: string };

function plusDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Finishes one move the officer tapped on the dashboard. Only a move open for this officer right
 * now can be finished, so a made-up or stale key changes nothing. Drafts are approved or skipped
 * through /api/cerebro/approvals, never here.
 */
export function finishMove(viewer: MoveViewer, key: string, outcome: MoveOutcome, now: Date = new Date()): FinishResult {
  const move = movesFor(viewer, now).moves.find((item) => item.key === key);
  if (!move) return { ok: false, code: "NOT_FOUND", error: "That one is already done." };
  const timeZone = timeZoneFor(viewer);

  if (outcome === "not_now") {
    // Back tomorrow; a one-time setup step or listing gives them a few days.
    const days = move.kind === "link" || move.kind === "review_link" ? 3 : 1;
    snoozeMove(viewer.sub, key, new Date(now.getTime() + days * DAY_MS), { now, timeZone });
    return { ok: true, state: gameFor(viewer, now) };
  }

  if (outcome === "not_for_me") {
    if (key !== "social:setup") return { ok: false, code: "INVALID", error: "That doesn't fit this move." };
    declineSocialPlan(viewer.sub, now);
    return { ok: true, state: gameFor(viewer, now) };
  }

  const pay = { key, points: move.points };
  if (move.kind === "call" && (outcome === "talked" || outcome === "no_answer")) {
    const stage = loanStageOf(readDb().crmLeads.find((crm) => crm.borrowerLeadId === move.leadId)?.status);
    const saved = updateTrackedBorrower(
      trackerViewer(viewer),
      {
        leadId: move.leadId,
        followUpOn: plusDays(localDay(now, timeZone), outcome === "talked" ? AFTER_TALK_DAYS : AFTER_NO_ANSWER_DAYS),
        ...(outcome === "talked" && stage === "new_lead" ? { stage: "contacted" } : {}),
      },
      now,
    );
    if (!saved.ok) return { ok: false, code: saved.code, error: saved.error };
    return { ok: true, state: gameFor(viewer, now, [pay]) };
  }
  if (move.kind === "stage" && (outcome === "same_stage" || outcome === "next_stage")) {
    if (outcome === "next_stage") {
      const next = NEXT_STAGE[loanStageOf(readDb().crmLeads.find((crm) => crm.borrowerLeadId === move.leadId)?.status)];
      if (!next) return { ok: false, code: "INVALID", error: "Open the borrower to change the stage." };
      const saved = updateTrackedBorrower(trackerViewer(viewer), { leadId: move.leadId, stage: next }, now);
      if (!saved.ok) return { ok: false, code: saved.code, error: saved.error };
    }
    return { ok: true, state: gameFor(viewer, now, [pay]) };
  }
  if (move.kind === "post" && outcome === "posted") return { ok: true, state: gameFor(viewer, now, [pay]) };
  return { ok: false, code: "INVALID", error: "That doesn't fit this move." };
}
