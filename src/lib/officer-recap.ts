import { officerTimeZone } from "./appointments";
import { needsOfficer } from "./cerebro-queue";
import { HOUSE_OFFICER_ID, houseOfficerRecord, isDemoOfficer } from "./crm";
import { listCerebroActions, readDb, writeDb } from "./db";
import { escapeHtml, sendEmail } from "./email";
import { leadAgentEnabled, runDueLeadRuns, todaysLeadRun } from "./lead-agent/run";
import { getPublicBusinessProfile } from "./local-seo";
import { LOAN_STAGE_LABEL, loanStageOf } from "./loan-stage";
import { localDay, localHour } from "./officer-local-time";
import { MARKETING_SITE_URL } from "./site";
import { isSelfLead, isTestLead } from "./test-leads";
import type { LoanOfficerRecord } from "./types";

/**
 * "While you were busy": what Cerebro did for a loan officer and what waits for them.
 *
 * The same summary answers "what did I miss?" in the officer's Cerebro chat (catch_up tool) and
 * goes out as one morning email, between 7 and 11 AM in the officer's time zone (never later, so
 * a release in the afternoon sends nothing until the next morning), only on a day there is
 * something in it. It covers the last 24 hours: new borrowers, emails Cerebro sent for them,
 * loans whose stage changed, what waits for the officer's OK, and today's appointments.
 *
 * Only the officer's own figures, from this app's records; no borrower contact details in the
 * email beyond first names. Never for a seeded demo officer. The officer can turn it off
 * (dailyRecap: false). It is one email to the account holder about their own account, so it
 * carries no marketing.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Goes out between 7 and 11 AM the officer's time; a day missed by then is skipped, never sent late. */
const RECAP_HOUR = 7;
const RECAP_LAST_HOUR = 11;

export interface OfficerRecap {
  since: string;
  newBorrowers: string[];
  cerebroEmailsSent: number;
  stageChanges: Array<{ borrower: string; stage: string }>;
  waitingForYou: Array<{ borrower: string; what: string }>;
  appointmentsToday: Array<{ borrower: string; start: string }>;
  /** Today's picks from Cerebro's lead run (src/lib/lead-agent/run.ts). Empty while that setting is off. */
  picks: Array<{ borrower: string; reason: string; note: string; actionable: boolean }>;
}

function firstName(name: string | undefined): string {
  return name?.trim().split(/\s+/)[0] || "A borrower";
}

const WAITING_LABEL: Record<string, string> = {
  callback_request: "wants a call back",
  follow_up_draft: "check-in email to approve",
  nudge_draft: "check-in email to approve",
  rate_alert_draft: "rate alert to approve",
  prequal_request: "asked for a prequal letter",
  prequal_letter_draft: "prequal letter to review",
  review_request_draft: "review request to approve",
  past_client_checkin_draft: "past client check-in to approve",
  lead_pick_draft: "Cerebro's pick: email to approve",
  social_post_draft: "weekly social post to review",
  marketing_email_draft: "weekly email to review",
};

export function buildOfficerRecap(officer: LoanOfficerRecord, now: Date = new Date()): OfficerRecap {
  const db = readDb();
  const sinceMs = now.getTime() - DAY_MS;
  const since = new Date(sinceMs).toISOString();
  const recent = (iso: string | undefined) => Boolean(iso) && Date.parse(iso!) >= sinceMs && Date.parse(iso!) <= now.getTime();
  // Test leads (reserved test domains, "(claude test)" or "Test" names) and the officer's own
  // try-outs (their own name or email as the borrower) never count.
  const mine = db.borrowerLeads.filter(
    (lead) => lead.assignedLoId === officer.id && !isTestLead(lead) && !isSelfLead(lead, officer),
  );
  const leadName = new Map(mine.map((lead) => [lead.id, firstName(lead.answers.name)]));
  const mineIds = new Set(leadName.keys());

  const actions = listCerebroActions(officer.id);
  const followUpsSent = db.followUps.filter((job) => mineIds.has(job.borrowerLeadId) && job.status === "sent" && recent(job.sentAt)).length;
  const actionsSent = actions.filter((action) => mineIds.has(action.borrowerLeadId) && action.status === "sent" && recent(action.sentAt)).length;

  const timeZone = officerTimeZone(officer);
  const today = localDay(now, timeZone);
  return {
    since,
    newBorrowers: mine.filter((lead) => recent(lead.createdAt)).map((lead) => firstName(lead.answers.name)),
    cerebroEmailsSent: followUpsSent + actionsSent,
    stageChanges: db.crmLeads
      .filter((crm) => crm.borrowerLeadId && mineIds.has(crm.borrowerLeadId) && recent(crm.stageUpdatedAt))
      .map((crm) => ({ borrower: leadName.get(crm.borrowerLeadId!) ?? "A borrower", stage: LOAN_STAGE_LABEL[loanStageOf(crm.status)] })),
    waitingForYou: actions
      .filter((action) => mineIds.has(action.borrowerLeadId) && needsOfficer(action))
      .map((action) => ({ borrower: leadName.get(action.borrowerLeadId) ?? "A borrower", what: WAITING_LABEL[action.kind] ?? "needs you" })),
    appointmentsToday: db.appointments
      .filter((item) => item.loId === officer.id && mineIds.has(item.borrowerLeadId) && item.status !== "cancelled" && localDay(new Date(item.start), timeZone) === today)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((item) => ({ borrower: leadName.get(item.borrowerLeadId) ?? "A borrower", start: item.start })),
    picks: leadAgentEnabled()
      ? (todaysLeadRun(db, officer, now)?.picks ?? []).filter((pick) => mineIds.has(pick.leadId)).map((pick) => ({ borrower: leadName.get(pick.leadId) ?? "A borrower", reason: pick.reason, note: pick.note, actionable: pick.nextStep !== "none" }))
      : [],
  };
}

export function recapIsEmpty(recap: OfficerRecap): boolean {
  return (
    !recap.newBorrowers.length &&
    !recap.cerebroEmailsSent &&
    !recap.stageChanges.length &&
    !recap.waitingForYou.length &&
    !recap.appointmentsToday.length &&
    // A pick with nothing to do about it never sends the email by itself.
    !recap.picks.some((pick) => pick.actionable)
  );
}

export function renderOfficerRecap(recap: OfficerRecap, officer: LoanOfficerRecord): { subject: string; html: string } {
  const timeZone = officerTimeZone(officer);
  const time = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const list = (items: string[]) => `<ul style="margin:0 0 14px;padding-left:20px">${items.map((item) => `<li style="margin:0 0 4px">${escapeHtml(item)}</li>`).join("")}</ul>`;
  const section = (title: string, body: string) => `<p style="margin:16px 0 6px;font-weight:700">${escapeHtml(title)}</p>${body}`;
  const parts: string[] = [];
  const waiting = recap.waitingForYou.length;
  if (waiting) parts.push(section(`Waiting for you (${waiting})`, list(recap.waitingForYou.slice(0, 10).map((item) => `${item.borrower}: ${item.what}`))));
  if (recap.picks.length) parts.push(section("Cerebro's picks today", list(recap.picks.map((item) => `${item.borrower}: ${item.reason} ${item.note}`))));
  if (recap.appointmentsToday.length) parts.push(section("Today's appointments", list(recap.appointmentsToday.map((item) => `${time(item.start)} with ${item.borrower}`))));
  if (recap.newBorrowers.length) parts.push(section(`New borrowers (${recap.newBorrowers.length})`, list(recap.newBorrowers.slice(0, 10))));
  if (recap.stageChanges.length) parts.push(section("Loan updates", list(recap.stageChanges.slice(0, 10).map((item) => `${item.borrower}: now ${item.stage}`))));
  if (recap.cerebroEmailsSent) {
    parts.push(`<p style="margin:16px 0 6px">Cerebro emailed your borrowers ${recap.cerebroEmailsSent} time${recap.cerebroEmailsSent === 1 ? "" : "s"} for you.</p>`);
  }
  const first = escapeHtml(officer.name.trim().split(/\s+/)[0] || "there");
  const dashboard = `${MARKETING_SITE_URL}/dashboard`;
  const business = getPublicBusinessProfile();
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">`,
    `<p style="margin:0 0 6px">Good morning, ${first}. Here's what happened in the last 24 hours.</p>`,
    ...parts,
    `<p style="margin:18px 0 14px"><a href="${escapeHtml(dashboard)}" style="color:#13254a;font-weight:600">Open your dashboard</a></p>`,
    `<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">Cerebro sends this summary on mornings when there's something in it. Turn it off any time on your <a href="${escapeHtml(`${MARKETING_SITE_URL}/dashboard/borrowers`)}" style="color:#64748b">Borrowers page</a>.<br>${escapeHtml(business.name)}, ${escapeHtml(`${business.streetAddress}, ${business.locality}, ${business.region} ${business.postalCode}`)}</p>`,
    `</div>`,
  ].join("");
  const subject = waiting ? `${waiting} thing${waiting === 1 ? "" : "s"} waiting for you, plus your Cerebro catch-up` : "Your Cerebro catch-up";
  return { subject, html };
}

/** Officers who get the morning email: every real account plus the owner's house book, unless turned off. */
export function recapOfficers(): LoanOfficerRecord[] {
  return readDb()
    .loanOfficers.filter((officer) => !isDemoOfficer(officer))
    .map((officer) => (officer.id === HOUSE_OFFICER_ID ? { ...officer, email: houseOfficerRecord().email } : officer))
    .filter((officer) => officer.dailyRecap !== false && officer.email?.includes("@"));
}

/**
 * Sends each officer's morning catch-up once, at or after 7 AM their time, on days with something
 * in it. Recorded only when the mail provider accepted it. Returns how many went out.
 */
export async function sendDueOfficerRecaps(now: Date = new Date(), send: typeof sendEmail = sendEmail, runLeads: (now: Date) => number = runDueLeadRuns): Promise<number> {
  // Cerebro's lead run comes first, from this one place, because both timers that send catch-ups
  // call this function: an officer's email never goes out before their picks for the day are
  // made. It covers officers who turned the email off too. Off unless its own setting is on, and
  // a failure there never stops the catch-ups.
  try {
    runLeads(now);
  } catch (error) {
    console.error("[officer-recap] lead run failed", error instanceof Error ? error.message : error);
  }
  let sent = 0;
  for (const officer of recapOfficers()) {
    try {
      const timeZone = officerTimeZone(officer);
      const today = localDay(now, timeZone);
      const hour = localHour(now, timeZone);
      if (officer.lastRecapOn === today || hour < RECAP_HOUR || hour >= RECAP_LAST_HOUR) continue;
      const recap = buildOfficerRecap(officer, now);
      if (recapIsEmpty(recap)) continue;
      const email = renderOfficerRecap(recap, officer);
      const result = await send({ to: officer.email, subject: email.subject, html: email.html, fromName: "Cerebro at YPN USA" });
      if (!result.sent) continue;
      writeDb((db) => {
        const record = db.loanOfficers.find((item) => item.id === officer.id);
        if (record) record.lastRecapOn = today;
      });
      sent += 1;
    } catch (error) {
      console.error("[officer-recap] failed for one officer", error instanceof Error ? error.message : error);
    }
  }
  return sent;
}
