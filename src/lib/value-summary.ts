import { officerTimeZone } from "./appointments";
import { isDemoOfficer } from "./crm";
import { readDb, writeDb } from "./db";
import { escapeHtml, sendEmail } from "./email";
import { getPublicBusinessProfile } from "./local-seo";
import { loanStageOf } from "./loan-stage";
import { localDay, localHour } from "./officer-local-time";
import { MARKETING_SITE_URL } from "./site";
import { isSelfLead, isTestLead } from "./test-leads";
import type { DbShape, LoanOfficerRecord } from "./types";

/**
 * "What Cerebro did for you": a loan officer's own last 30 days, added up from this app's
 * records, so they can see what the assistant they pay for actually did.
 *
 * Shown at the top of /dashboard/activity, answered in the officer's Cerebro chat (my_results),
 * and emailed once a month when CEREBRO_VALUE_SUMMARY_ENABLED=true.
 *
 * Every figure is a count. There is no estimate of hours or money saved, and "loans closed" is
 * the number of loans marked Closed, not a claim that Cerebro closed them. Test leads and the
 * officer's own try-outs never count, and no borrower is named.
 */

export const VALUE_SUMMARY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The monthly email goes out on a morning in the first week of the month, officer's time. */
const SEND_FIRST_HOUR = 7;
const SEND_LAST_HOUR = 11;
const SEND_LAST_DAY_OF_MONTH = 7;

export function valueSummaryEmailEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CEREBRO_VALUE_SUMMARY_ENABLED?.trim().toLowerCase() === "true";
}

export interface ValueSummary {
  since: string;
  days: number;
  newBorrowers: number;
  /** Emails Cerebro sent to the officer's borrowers: its own messages and the follow-up journey. */
  emailsSent: number;
  /** Middle value of the minutes from a new borrower arriving to Cerebro's first email to them. */
  medianFirstEmailMinutes?: number;
  callsBooked: number;
  /** Emails, letters and posts Cerebro wrote for the officer. Borrowers' own requests are not drafts. */
  draftsPrepared: number;
  /** Different borrowers Cerebro's lead run picked for the officer to contact. */
  borrowersPicked: number;
  loansClosed: number;
}

type SummarySource = Pick<DbShape, "borrowerLeads" | "crmLeads" | "cerebroActions" | "followUps" | "appointments" | "leadAgentRuns">;

/** A borrower's own request sits in the queue too; it is not something Cerebro prepared. */
const REQUEST_KINDS = new Set(["callback_request", "prequal_request"]);

export function buildValueSummary(db: SummarySource, officer: LoanOfficerRecord, now: Date = new Date(), days: number = VALUE_SUMMARY_DAYS): ValueSummary {
  const nowMs = now.getTime();
  const sinceMs = nowMs - days * DAY_MS;
  const inWindow = (iso: string | undefined) => {
    const at = iso ? Date.parse(iso) : Number.NaN;
    return !Number.isNaN(at) && at >= sinceMs && at <= nowMs;
  };
  const mine = db.borrowerLeads.filter((lead) => lead.assignedLoId === officer.id && !isTestLead(lead) && !isSelfLead(lead, officer));
  const mineIds = new Set(mine.map((lead) => lead.id));
  const actions = db.cerebroActions.filter((item) => item.loId === officer.id && mineIds.has(item.borrowerLeadId));
  const jobs = db.followUps.filter((job) => mineIds.has(job.borrowerLeadId) && job.status === "sent");

  const sends = new Map<string, number[]>();
  const noteSend = (leadId: string, iso: string | undefined) => {
    const at = iso ? Date.parse(iso) : Number.NaN;
    if (!Number.isNaN(at)) sends.set(leadId, [...(sends.get(leadId) ?? []), at]);
  };
  for (const item of actions) if (item.status === "sent") noteSend(item.borrowerLeadId, item.sentAt);
  for (const job of jobs) noteSend(job.borrowerLeadId, job.sentAt);

  const newLeads = mine.filter((lead) => inWindow(lead.createdAt));
  const waits = newLeads
    .map((lead) => {
      const created = Date.parse(lead.createdAt);
      const first = (sends.get(lead.id) ?? []).filter((at) => at >= created).sort((a, b) => a - b)[0];
      return first === undefined ? undefined : (first - created) / 60_000;
    })
    .filter((minutes): minutes is number => minutes !== undefined)
    .sort((a, b) => a - b);
  const middle = Math.floor(waits.length / 2);
  const median = waits.length === 0 ? undefined : waits.length % 2 ? waits[middle] : (waits[middle - 1] + waits[middle]) / 2;

  const picked = new Set<string>();
  for (const run of db.leadAgentRuns) {
    if (run.officerId !== officer.id || !inWindow(run.createdAt)) continue;
    for (const pick of run.picks) if (mineIds.has(pick.leadId)) picked.add(pick.leadId);
  }

  return {
    since: new Date(sinceMs).toISOString(),
    days,
    newBorrowers: newLeads.length,
    emailsSent: actions.filter((item) => item.status === "sent" && inWindow(item.sentAt)).length + jobs.filter((job) => inWindow(job.sentAt)).length,
    ...(median === undefined ? {} : { medianFirstEmailMinutes: Math.round(median) }),
    callsBooked: db.appointments.filter((item) => item.loId === officer.id && mineIds.has(item.borrowerLeadId) && item.status !== "cancelled" && inWindow(item.createdAt)).length,
    draftsPrepared: actions.filter((item) => !REQUEST_KINDS.has(item.kind) && inWindow(item.createdAt)).length,
    borrowersPicked: picked.size,
    loansClosed: db.crmLeads.filter((crm) => crm.borrowerLeadId && mineIds.has(crm.borrowerLeadId) && loanStageOf(crm.status) === "closed" && inWindow(crm.stageUpdatedAt)).length,
  };
}

export function valueSummaryIsEmpty(summary: ValueSummary): boolean {
  return !summary.newBorrowers && !summary.emailsSent && !summary.callsBooked && !summary.draftsPrepared && !summary.borrowersPicked && !summary.loansClosed;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function waitWords(minutes: number): string {
  if (minutes < 1) return "within a minute";
  if (minutes < 90) return `${count(minutes, "minute", "minutes")} after`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `about ${count(hours, "hour", "hours")} after`;
  return `about ${count(Math.round(hours / 24), "day", "days")} after`;
}

/** The summary as plain sentences, one per figure that is not zero. Empty when there is nothing to say. */
export function valueSummaryLines(summary: ValueSummary): string[] {
  const lines: string[] = [];
  if (summary.newBorrowers) lines.push(`${count(summary.newBorrowers, "new borrower", "new borrowers")} came in`);
  if (summary.emailsSent) lines.push(`Cerebro sent ${count(summary.emailsSent, "email", "emails")} to your borrowers for you`);
  if (summary.medianFirstEmailMinutes !== undefined) {
    const wait = waitWords(summary.medianFirstEmailMinutes);
    lines.push(`Cerebro's first email usually went out ${wait}${wait.endsWith("after") ? " a new borrower came in" : " of a new borrower coming in"}`);
  }
  if (summary.callsBooked) lines.push(`${count(summary.callsBooked, "call was", "calls were")} booked`);
  if (summary.draftsPrepared) lines.push(`Cerebro prepared ${count(summary.draftsPrepared, "draft", "drafts")} for you`);
  if (summary.borrowersPicked) lines.push(`Cerebro picked ${count(summary.borrowersPicked, "borrower", "borrowers")} for you to contact`);
  if (summary.loansClosed) lines.push(`${count(summary.loansClosed, "loan", "loans")} closed`);
  return lines;
}

export function renderValueSummary(summary: ValueSummary, officer: LoanOfficerRecord): { subject: string; html: string } {
  const first = escapeHtml(officer.name.trim().split(/\s+/)[0] || "there");
  const business = getPublicBusinessProfile();
  const items = valueSummaryLines(summary).map((line) => `<li style="margin:0 0 6px">${escapeHtml(line)}</li>`).join("");
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">`,
    `<p style="margin:0 0 10px">Hi ${first}. Here is what happened on your account in the last ${summary.days} days.</p>`,
    `<ul style="margin:0 0 14px;padding-left:20px">${items}</ul>`,
    `<p style="margin:0 0 14px">These are counts from your own account. <a href="${escapeHtml(`${MARKETING_SITE_URL}/dashboard/activity`)}" style="color:#13254a;font-weight:600">See the details</a></p>`,
    `<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">Cerebro sends this once a month when there is something in it. Turning off the morning summary on your <a href="${escapeHtml(`${MARKETING_SITE_URL}/dashboard/borrowers`)}" style="color:#64748b">Borrowers page</a> turns this off too.<br>${escapeHtml(business.name)}, ${escapeHtml(`${business.streetAddress}, ${business.locality}, ${business.region} ${business.postalCode}`)}</p>`,
    `</div>`,
  ].join("");
  return { subject: `What Cerebro did for you in the last ${summary.days} days`, html };
}

/**
 * Emails each officer their summary once a month: on a morning in the first week, their time,
 * only when there is something in it. Recorded only when the mail provider accepted it. Off
 * unless CEREBRO_VALUE_SUMMARY_ENABLED=true. Returns how many went out.
 */
export async function sendDueValueSummaries(now: Date = new Date(), send: typeof sendEmail = sendEmail): Promise<number> {
  if (!valueSummaryEmailEnabled()) return 0;
  let sent = 0;
  const db = readDb();
  for (const officer of db.loanOfficers) {
    try {
      if (isDemoOfficer(officer) || officer.dailyRecap === false || !officer.email?.includes("@")) continue;
      const timeZone = officerTimeZone(officer);
      const day = localDay(now, timeZone);
      const month = day.slice(0, 7);
      const hour = localHour(now, timeZone);
      if (officer.lastValueSummaryOn === month || Number(day.slice(8)) > SEND_LAST_DAY_OF_MONTH || hour < SEND_FIRST_HOUR || hour >= SEND_LAST_HOUR) continue;
      const summary = buildValueSummary(db, officer, now);
      if (valueSummaryIsEmpty(summary)) continue;
      const email = renderValueSummary(summary, officer);
      const result = await send({ to: officer.email, subject: email.subject, html: email.html, fromName: "Cerebro at YPN USA" });
      if (!result.sent) continue;
      writeDb((store) => {
        const record = store.loanOfficers.find((item) => item.id === officer.id);
        if (record) record.lastValueSummaryOn = month;
      });
      sent += 1;
    } catch (error) {
      console.error("[value-summary] failed for one officer", error instanceof Error ? error.message : error);
    }
  }
  return sent;
}
