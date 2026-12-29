import { complianceOfficerOf } from "@/lib/ai/follow-up-tools";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { applyComplianceGuardrails, describeBlock } from "@/lib/compliance/guardrails";
import { canContact } from "@/lib/consent";
import { borrowerFacingOfficer, HOUSE_OFFICER_ID, houseOfficerRecord } from "@/lib/crm";
import { claimCerebroActionForSend, readDb, saveCerebroAction } from "@/lib/db";
import { escapeHtml, sendEmail } from "@/lib/email";
import { followUpsAllowed, stageForLead, stageStopReason } from "@/lib/loan-stage";
import { sendTextMessage, textingConfigured } from "@/lib/outreach";
import { BUSINESS_ADDRESS_LINE, BUSINESS_NAME } from "@/lib/business-profile";
import { isNumberStopped } from "@/lib/sms-stops";
import { unsubscribeHeaders, unsubscribeUrl } from "@/lib/unsubscribe-link";
import type { BorrowerLeadRecord, CerebroQueuedActionRecord, LoanOfficerRecord } from "@/lib/types";
import { isTestLead } from "./test-leads";

/**
 * Sends Cerebro's follow-up emails to borrowers, so a borrower hears back while their loan
 * officer is busy.
 *
 * What goes out: check-ins, rate alerts and first replies (AUTO_SEND_KINDS), and since
 * SELF_SEND_SINCE also review requests, past-client check-ins and lead picks
 * (APPROVAL_ONLY_KINDS) and texts, so a busy officer does not have to open a queue. An officer
 * in "live" mode (the default) has them sent on their own; in "approve" mode only after they
 * approve. Prequal letters (they state amounts) and callback requests (a person has to dial)
 * never go out on their own.
 *
 * Every send, in order:
 * 1. The borrower's consent and opt-out record for the channel (src/lib/consent.ts).
 * 2. The advertising checks (no rates, payments, guarantees, invented track record).
 * 3. The shared compliance engine (src/lib/compliance): officer NMLS, company NMLS, state
 *    lines, Equal Housing, and no messages to states the officer isn't licensed in. A message
 *    sent without the officer looking at it must also have a known borrower state that the
 *    officer has listed a license for; otherwise it waits for the officer's OK.
 * 4. Email through Resend, from support@ypnus.com with the officer's name, the officer as
 *    reply-to, a line naming Cerebro as the officer's AI assistant, and a one-click
 *    unsubscribe link.
 *
 * Texts and calls are held until a texting provider is set up. Anything held for a reason that
 * can clear on its own is retried on the next pass; anything needing the officer goes back to
 * "awaiting_approval" with the reason.
 */

export const AUTO_SEND_KINDS: ReadonlySet<CerebroQueuedActionRecord["kind"]> = new Set([
  "follow_up_draft",
  "nudge_draft",
  "rate_alert_draft",
]);

/**
 * Kinds that used to wait for the officer's approval every time. From SELF_SEND_SINCE they go
 * out on their own for an officer in "live" mode, through the same checks as every other send.
 * One written before that moment was promised to wait, and still does.
 */
export const APPROVAL_ONLY_KINDS: ReadonlySet<CerebroQueuedActionRecord["kind"]> = new Set(["review_request_draft", "past_client_checkin_draft", "lead_pick_draft"]);

/** Messages that push toward a first conversation, so a booking makes them stale. Rate alerts are not. */
const BOOKING_SENSITIVE_KINDS: ReadonlySet<CerebroQueuedActionRecord["kind"]> = new Set(["follow_up_draft", "nudge_draft"]);

/** Never more than this many emails in one pass (cost and sender-reputation guard). */
const MAX_SENDS_PER_PASS = 25;
const NMLS_PLACEHOLDER = "[add your NMLS ID]";

/**
 * Drafts queued before live replies existed were promised to wait for the officer, so only
 * items created from this moment on are ever sent without an approval.
 */
export const LIVE_REPLIES_SINCE = "2026-11-16T12:30:00Z";

/**
 * From this moment, review requests, past-client check-ins, lead picks and texts are sent
 * without waiting for the officer. Anything queued earlier keeps the old promise (it waits), so
 * turning this on never sends a backlog at once. Set it to the release time when this ships.
 */
export const SELF_SEND_SINCE = "2026-12-18T00:00:00Z";

/** Written for a borrower whose loan has closed, so the "stop at Closed" rule does not apply. */
const AFTER_CLOSING_KINDS: ReadonlySet<CerebroQueuedActionRecord["kind"]> = new Set(["review_request_draft", "past_client_checkin_draft"]);

const STOP_LINE = /Reply STOP to opt out/i;

/**
 * Whether Cerebro itself sends this text: only one written since SELF_SEND_SINCE, and only when a
 * texting provider is set up. An older text was written for the officer's own phone and stays
 * theirs. The one rule for both the sender here and the officer's queue (src/lib/cerebro-queue.ts).
 */
export function cerebroTextsIt(action: { channel: CerebroQueuedActionRecord["channel"]; createdAt?: string }): boolean {
  return action.channel === "text" && Boolean(action.createdAt) && Date.parse(action.createdAt as string) >= Date.parse(SELF_SEND_SINCE) && textingConfigured();
}

/** Opens a text nobody reviewed: who it is from, and that an AI assistant wrote it. */
export function textSenderLine(officer: Pick<LoanOfficerRecord, "name">): string {
  return `YPN USA: Cerebro, AI assistant for ${officer.name}.`;
}


export function officerFor(loId: string): LoanOfficerRecord {
  const found = readDb().loanOfficers.find((officer) => officer.id === loId);
  if (!found) return houseOfficerRecord();
  return borrowerFacingOfficer(loId === HOUSE_OFFICER_ID ? { ...houseOfficerRecord(), ...found } : found);
}

export function replyModeFor(officer: LoanOfficerRecord): "live" | "approve" {
  return officer.cerebroReplyMode === "approve" ? "approve" : "live";
}

// The link helpers live in src/lib/unsubscribe-link.ts (the follow-up journey uses them too).
export { unsubscribeToken, unsubscribeUrl, verifyUnsubscribeToken } from "@/lib/unsubscribe-link";

export function emailHtml(body: string, officer: LoanOfficerRecord, borrowerLeadId: string, sentWithoutReview: boolean): string {
  const firstName = officer.name.split(/\s+/)[0] || officer.name;
  const header = sentWithoutReview
    ? `<p style="font-size:13px;color:#555;margin:0 0 16px">Sent by Cerebro, the AI assistant for ${escapeHtml(officer.name)}. Reply to reach ${escapeHtml(firstName)} directly.</p>`
    : "";
  const text = escapeHtml(body).replace(/\n/g, "<br>");
  const footer = [
    sentWithoutReview
      ? `Cerebro is an AI assistant. It can't quote rates or make loan decisions; ${escapeHtml(firstName)} handles those.`
      : `Sent with the help of Cerebro, ${escapeHtml(firstName)}'s AI assistant.`,
    `<a href="${escapeHtml(unsubscribeUrl(borrowerLeadId))}">Unsubscribe</a> from these emails.`,
    // The sender's postal address, which every commercial email must carry.
    escapeHtml(`${BUSINESS_NAME}, ${BUSINESS_ADDRESS_LINE}`),
  ].join("<br>");
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#13254a">${header}${text}<hr style="border:none;border-top:1px solid #ddd;margin:20px 0"><p style="font-size:12px;color:#666">${footer}</p></div>`;
}

export type DispatchDecision =
  | { action: "send"; channel: "email" | "text"; to: string; subject: string; body: string; sentWithoutReview: boolean }
  /** Can clear on its own (quiet hours, no provider yet): retried next pass. */
  | { action: "hold"; reason: string }
  /** Needs the officer: goes back to their approval queue with the reason. */
  | { action: "needs_officer"; reason: string }
  | { action: "skip" };

/** How long a send claim holds. A claim older than this was left by a pass that stopped mid-send. */
export const SEND_CLAIM_MS = 10 * 60 * 1000;

/** True while a pass is emailing this item: nobody may decide on it or rewrite it. */
export function isBeingSent(action: Pick<CerebroQueuedActionRecord, "sendingAt">, now = new Date()): boolean {
  if (!action.sendingAt) return false;
  const age = now.getTime() - Date.parse(action.sendingAt);
  return Number.isFinite(age) && age < SEND_CLAIM_MS;
}

/** Pure decision for one queued item. */
export function decideDispatch(
  action: CerebroQueuedActionRecord,
  lead: BorrowerLeadRecord | undefined,
  officer: LoanOfficerRecord,
  db: ReturnType<typeof readDb>,
  now: Date,
): DispatchDecision {
  if (action.status === "dismissed" || action.status === "sent") return { action: "skip" };
  // Weekly marketing copy is for the officer to post or send themselves; it has no borrower.
  if (action.borrowerLeadId.startsWith("weekly-marketing-")) return { action: "skip" };
  const approved = action.status === "approved" || Boolean(action.approvedAt);
  const sinceSelfSend = Date.parse(action.createdAt) >= Date.parse(SELF_SEND_SINCE);
  if (APPROVAL_ONLY_KINDS.has(action.kind)) {
    // One written while these still waited for the officer goes out only with their approval.
    if (!approved && !sinceSelfSend) return { action: "skip" };
  } else if (!AUTO_SEND_KINDS.has(action.kind)) return { action: "skip" };
  if (isBeingSent(action, now)) return { action: "skip" };
  // Cerebro never makes a call. A text the officer approved before Cerebro could send texts was
  // theirs to send from their own phone, and may already have gone: it is never sent again.
  const textsIt = cerebroTextsIt(action);
  if (approved && action.channel !== "email" && !textsIt) return { action: "skip" };
  const live = replyModeFor(officer) === "live";
  // Waiting on the officer: either they asked to approve first, or it was sent back with a reason.
  if (action.status === "awaiting_approval" && (!live || action.holdReason)) return { action: "skip" };
  if (action.status === "held" && !approved && !live) return { action: "skip" };
  if (!lead) return { action: "needs_officer", reason: "Needs your OK: the lead no longer exists." };
  // Written for another officer before the lead moved (a ZIP code claim or a reroute): never send it.
  if (lead.assignedLoId !== action.loId) return { action: "skip" };
  if (isTestLead(lead)) return { action: "skip" };
  // They sent something that may be an opt-out (src/lib/opt-out.ts): a person reads it first.
  if (!approved && lead.outreachPausedAt) return { action: "needs_officer", reason: "Needs your OK: the borrower may have asked us to stop. Read their message first." };
  // One of Cerebro's lead picks is a "let's talk" check-in written for the borrower's situation
  // on the day it was drafted. Even after the officer approved it, it does not go out once the
  // loan has moved past the early stages or the borrower has since booked a call.
  if (action.kind === "lead_pick_draft") {
    const stage = stageForLead(db.crmLeads, lead.id);
    if (!followUpsAllowed(stage, "nurture")) return { action: "needs_officer", reason: `Needs your OK: ${stageStopReason(stage)}.` };
    if (db.appointments.some((item) => item.borrowerLeadId === lead.id && item.status !== "cancelled" && Date.parse(item.end) > now.getTime() && item.createdAt > action.createdAt)) {
      return { action: "needs_officer", reason: "Needs your OK: the borrower booked a call after this was written." };
    }
  }
  // A follow-up or nudge written before the borrower booked a call is out of date: it would ask
  // them to do what they already did. It never goes out on its own.
  if (
    !approved &&
    BOOKING_SENSITIVE_KINDS.has(action.kind) &&
    db.appointments.some(
      (item) => item.borrowerLeadId === lead.id && item.status !== "cancelled" && Date.parse(item.end) > now.getTime() && item.createdAt > action.createdAt,
    )
  ) {
    return { action: "needs_officer", reason: "Needs your OK: the borrower booked a call after this was written." };
  }
  // The loan stage the officer set: check-ins and nudges stop once an application is in, and
  // nothing goes to a Closed or Lost lead on its own. An officer's own approval still sends it.
  if (!approved && !AFTER_CLOSING_KINDS.has(action.kind)) {
    const stage = stageForLead(db.crmLeads, lead.id);
    if (!followUpsAllowed(stage, action.kind === "rate_alert_draft" ? "requested" : "nurture")) {
      return { action: "needs_officer", reason: `Needs your OK: ${stageStopReason(stage)}.` };
    }
  }
  if (!approved && Date.parse(action.createdAt) < Date.parse(LIVE_REPLIES_SINCE)) {
    return action.status === "awaiting_approval" ? { action: "skip" } : { action: "needs_officer", reason: "Needs your OK: drafted before Cerebro sent emails on its own." };
  }

  const consentChannel = action.channel === "email" ? "email" : action.channel === "text" ? "sms" : "call";
  const contact = canContact({ db, borrowerLeadId: lead.id, channel: consentChannel, legacyConsent: lead.answers.contactConsent === true, zip: lead.answers.zip, now });
  if (!contact.allowed) {
    if (contact.reason === "quiet_hours") return { action: "hold", reason: "Outside the hours texts are allowed where the borrower lives; will retry." };
    if (contact.reason === "location_unknown") return { action: "needs_officer", reason: "Needs your OK: add the borrower's ZIP code first, so Cerebro knows their local time." };
    return { action: "needs_officer", reason: contact.reason === "opted_out" ? "Needs your OK: the borrower opted out, so it won't be sent." : "Needs your OK: no consent on record to contact them this way." };
  }
  const isText = action.channel === "text";
  if (action.channel !== "email" && !textsIt) return { action: "hold", reason: "Texts and calls wait until texting is set up." };
  const to = (isText ? lead.answers.phone : lead.answers.email)?.trim();
  if (!to) return { action: "needs_officer", reason: isText ? "Needs your OK: no phone number on the lead." : "Needs your OK: no email address on the lead." };
  if (isText && isNumberStopped(db, to)) return { action: "needs_officer", reason: "Needs your OK: this number replied STOP, so it won't be texted." };
  if (action.body.includes(NMLS_PLACEHOLDER)) return { action: "needs_officer", reason: "Needs your OK: add your NMLS ID to your profile first." };

  const problems = checkMarketingCompliance({ fields: { message: `${action.subject ?? ""}\n${action.body}` }, nmlsId: officer.nmlsId, companyNmlsId: officer.companyNmlsId });
  if (problems.length) return { action: "needs_officer", reason: `Needs your OK: ${problems[0]}` };

  // Every text ends with the opt-out line, whoever wrote it. One nobody reviewed also opens by
  // saying who it is from and that an AI assistant wrote it, as an unreviewed email does.
  const opened = isText && !approved && !action.body.startsWith("YPN USA:") ? `${textSenderLine(officer)} ${action.body.trimStart()}` : action.body;
  const draft = isText && !STOP_LINE.test(opened) ? `${opened.trimEnd()} Reply STOP to opt out.` : opened;
  const guarded = applyComplianceGuardrails({ text: draft, channel: isText ? "sms" : "email", officer: complianceOfficerOf(officer), zip: lead.answers.zip });
  if (guarded.blocked) return { action: "needs_officer", reason: `Needs your OK: ${describeBlock(guarded.reasons[0], guarded.state)}` };
  const sentWithoutReview = !approved;
  if (sentWithoutReview) {
    // Nobody looked at it: require a known state the officer is licensed in.
    if (!guarded.state) return { action: "needs_officer", reason: "Needs your OK: the borrower's state isn't known." };
    if (!(officer.licenses ?? []).some((license) => license.state.toUpperCase() === guarded.state)) {
      return { action: "needs_officer", reason: `Needs your OK: list your license for ${guarded.state} in your profile, or approve this one yourself.` };
    }
  }
  return { action: "send", channel: isText ? "text" : "email", to, subject: action.subject ?? `A note from ${officer.name}`, body: guarded.text, sentWithoutReview };
}

export interface DispatchResult {
  sent: number;
  held: number;
  toOfficer: number;
}

/** One pass over the queue. Never throws for a single item; each item records why it waited. */
export async function dispatchCerebroMessages(
  now = new Date(),
  send: typeof sendEmail = sendEmail,
  sendText: typeof sendTextMessage = sendTextMessage,
): Promise<DispatchResult> {
  const listedActions = readDb().cerebroActions;
  const result: DispatchResult = { sent: 0, held: 0, toOfficer: 0 };
  const stamp = now.toISOString();

  for (const listed of listedActions) {
    if (result.sent >= MAX_SENDS_PER_PASS) break;
    // A pass can take a while (one email at a time), so decide on the record as it is now: the
    // officer may have edited it, or the borrower may have opted out or booked a call.
    const db = readDb();
    const action = db.cerebroActions.find((item) => item.id === listed.id);
    if (!action) continue;
    const officer = officerFor(action.loId);
    const lead = db.borrowerLeads.find((item) => item.id === action.borrowerLeadId);
    const decision = decideDispatch(action, lead, officer, db, now);
    if (decision.action === "skip") continue;
    if (decision.action === "hold") {
      if (action.status !== "held" || action.holdReason !== decision.reason) {
        saveCerebroAction({ ...action, sendingAt: undefined, status: "held", holdReason: decision.reason, updatedAt: stamp });
      }
      result.held++;
      continue;
    }
    if (decision.action === "needs_officer") {
      saveCerebroAction({ ...action, sendingAt: undefined, status: "awaiting_approval", holdReason: decision.reason, updatedAt: stamp });
      result.toOfficer++;
      continue;
    }
    // Claim it before the email goes out, in one locked write that only succeeds if the record is
    // still the one just decided on. From here the officer can't dismiss or edit it and a
    // borrower's new request can't rewrite it, so the email matches the record it is saved as.
    const claimed = claimCerebroActionForSend(action.id, action, stamp, SEND_CLAIM_MS);
    if (!claimed) continue;
    let outcome: { sent: boolean; reason?: string };
    if (decision.channel === "text") {
      const text = await sendText(
        { eventId: action.id, officer, lead: lead as BorrowerLeadRecord, to: decision.to, body: decision.body, ...(decision.sentWithoutReview ? {} : { approvedAt: action.approvedAt ?? action.updatedAt }) },
        now,
      );
      if (text.status === "held") {
        // The send gate: not now, but it can clear by itself.
        saveCerebroAction({ ...claimed, sendingAt: undefined, status: "held", holdReason: text.reason, updatedAt: stamp });
        result.held++;
        continue;
      }
      if (text.status === "person" || text.status === "stopped") {
        saveCerebroAction({ ...claimed, sendingAt: undefined, status: "awaiting_approval", holdReason: text.reason, updatedAt: stamp });
        result.toOfficer++;
        continue;
      }
      outcome = text.status === "sent" ? { sent: true } : { sent: false, reason: text.reason };
    } else {
      outcome = await send({
        to: decision.to,
        subject: decision.subject,
        html: emailHtml(decision.body, officer, action.borrowerLeadId, decision.sentWithoutReview),
        replyTo: officer.email,
        fromName: `${officer.name} via YPN USA`,
        headers: unsubscribeHeaders(action.borrowerLeadId),
      });
    }
    if (!outcome.sent) {
      saveCerebroAction({ ...claimed, sendingAt: undefined, status: "held", holdReason: `${decision.channel === "text" ? "Text" : "Email"} didn't send: ${outcome.reason ?? "unknown error"}`, updatedAt: stamp });
      result.held++;
      continue;
    }
    saveCerebroAction({ ...claimed, sendingAt: undefined, status: "sent", body: decision.body, sentAt: stamp, holdReason: undefined, updatedAt: stamp });
    result.sent++;
  }
  return result;
}

let timer: ReturnType<typeof setInterval> | null = null;
let busy = false;

/** Every 5 minutes, sends what is due. Off with CEREBRO_DISPATCH_DISABLED=true. */
export function startCerebroDispatchSchedule(): void {
  if (timer || process.env.CEREBRO_DISPATCH_DISABLED === "true") return;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      // Cerebro's own upkeep first (drafts for follow-ups that are due, stages, next dates), so a
      // problem there never stops the sends and the sends see an up-to-date list.
      const { runCerebroDeskSafely } = await import("./cerebro-desk");
      runCerebroDeskSafely();
      const result = await dispatchCerebroMessages();
      const { retryPendingConfirmations, retryProviderCleanup, sendDueReminders } = await import("./appointments");
      const reminders = await sendDueReminders();
      if (reminders) console.log(`[cerebro-dispatch] sent ${reminders} appointment reminder(s)`);
      const confirmed = await retryPendingConfirmations();
      if (confirmed) console.log(`[cerebro-dispatch] finished ${confirmed} appointment confirmation(s) on retry`);
      await retryProviderCleanup();
      const { retryDemoEmails } = await import("./demo-autoreply");
      const demoEmails = await retryDemoEmails();
      if (demoEmails) console.log(`[cerebro-dispatch] sent ${demoEmails} demo email(s) on retry`);
      const { sendDueOfficerRecaps } = await import("./officer-recap");
      const recaps = await sendDueOfficerRecaps();
      if (recaps) console.log(`[cerebro-dispatch] sent ${recaps} morning catch-up email(s)`);
      const { sendDueValueSummaries } = await import("./value-summary");
      const summaries = await sendDueValueSummaries();
      if (summaries) console.log(`[cerebro-dispatch] sent ${summaries} monthly summary email(s)`);
      if (result.sent || result.toOfficer) console.log(`[cerebro-dispatch] sent ${result.sent}, held ${result.held}, back to officer ${result.toOfficer}`);
    } catch (error) {
      console.error("[cerebro-dispatch] pass failed", error instanceof Error ? error.message : error);
    } finally {
      busy = false;
    }
  };
  timer = setInterval(() => void tick(), 5 * 60 * 1000);
  timer.unref?.();
  setTimeout(() => void tick(), 90_000).unref?.();
}
