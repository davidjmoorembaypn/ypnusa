import { escapeHtml, sendEmail } from "@/lib/email";
import { readDb, writeDb } from "@/lib/db";
import { getPublicBusinessProfile } from "@/lib/local-seo";
import { signValue, verifySignedValue } from "@/lib/session";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { WebsiteSeoCheckRecord } from "@/lib/types";
import type { SeoReport } from "./analyze";
import { contextForUser, saveWebsiteCheck, storedReport } from "./officer";
import { runWebsiteCheck, type RunDeps } from "./run";

/**
 * Monthly website re-check: about 30 days after an officer's last check, the site is checked
 * again and the officer gets one short email with the new score and what changed, which brings
 * them back to the dashboard. Runs from the 5-minute automation job, one site per run, only
 * between 8 AM and 6 PM Pacific. Every email has a one-click unsubscribe, and the officer can
 * turn it off on the Website SEO check page.
 */

export const MONTHLY_INTERVAL_MS = 30 * 24 * 60 * 60_000;
const SEND_FROM_HOUR = 8;
const SEND_UNTIL_HOUR = 18;

const tokenFor = (monthlyId: string) => signValue(`seo-monthly-unsub:${monthlyId}`);

export function monthlyUnsubscribeUrl(monthlyId: string): string {
  return `${MARKETING_SITE_URL}/unsubscribe?${new URLSearchParams({ s: monthlyId, t: tokenFor(monthlyId) })}`;
}

export function monthlyOneClickUrl(monthlyId: string): string {
  return `${MARKETING_SITE_URL}/api/unsubscribe?${new URLSearchParams({ s: monthlyId, t: tokenFor(monthlyId) })}`;
}

export type MonthlyUnsubscribeOutcome = "unsubscribed" | "invalid" | "not_saved";

/** Turns off the monthly email for the officer whose link this is. */
export function unsubscribeMonthlyCheck(monthlyId: string, token: string): MonthlyUnsubscribeOutcome {
  if (!/^[\w-]{1,80}$/.test(monthlyId) || !token || !verifySignedValue(`seo-monthly-unsub:${monthlyId}`, token)) return "invalid";
  try {
    let found = false;
    writeDb((db) => {
      const record = db.websiteSeoChecks.find((item) => item.monthlyId === monthlyId);
      if (record) {
        record.monthlyEmail = false;
        found = true;
      }
    });
    // A link for a record that's gone has nothing left to send: treat it as done.
    void found;
    return "unsubscribed";
  } catch {
    return "not_saved";
  }
}

function pacificHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(now));
}

/** The record due for its monthly re-check, oldest first, or null. */
export function dueMonthlyCheck(now: Date, records: WebsiteSeoCheckRecord[] = readDb().websiteSeoChecks): WebsiteSeoCheckRecord | null {
  const due = records
    .filter((r) => r.monthlyEmail !== false && r.email?.includes("@") && r.monthlyId)
    .filter((r) => now.getTime() - Date.parse(r.checkedAt) >= MONTHLY_INTERVAL_MS)
    .filter((r) => !r.lastMonthlyAt || now.getTime() - Date.parse(r.lastMonthlyAt) >= MONTHLY_INTERVAL_MS - 24 * 60 * 60_000)
    .sort((a, b) => Date.parse(a.checkedAt) - Date.parse(b.checkedAt));
  return due[0] ?? null;
}

export function renderMonthlyEmail(input: {
  record: WebsiteSeoCheckRecord;
  before: SeoReport | null;
  after: SeoReport;
}): { subject: string; html: string } {
  const { record, before, after } = input;
  const change = before ? after.score - before.score : 0;
  const changeWords = !before
    ? ""
    : change > 0
      ? `up ${change} point${change === 1 ? "" : "s"}`
      : change < 0
        ? `down ${-change} point${change === -1 ? "" : "s"}`
        : "no change";
  const beforeStatus = new Map((before?.checks ?? []).map((c) => [c.id, c.status]));
  const fixed = after.checks.filter((c) => c.status === "pass" && beforeStatus.has(c.id) && beforeStatus.get(c.id) !== "pass");
  const newProblems = after.checks.filter((c) => c.status === "fail" && beforeStatus.get(c.id) === "pass");
  const top = after.checks.filter((c) => c.status === "fail" || c.status === "warn").slice(0, 3);
  const item = (text: string) => `<li style="margin:0 0 4px">${escapeHtml(text)}</li>`;
  const list = (items: string[]) => `<ul style="margin:0 0 14px;padding-left:20px">${items.map(item).join("")}</ul>`;
  const section = (title: string, body: string) => `<p style="margin:16px 0 6px;font-weight:700">${escapeHtml(title)}</p>${body}`;
  const parts: string[] = [];
  if (fixed.length) parts.push(section("Fixed since last month", list(fixed.map((c) => c.label))));
  if (newProblems.length) parts.push(section("New problems", list(newProblems.map((c) => `${c.label}: ${c.found}`))));
  if (top.length) parts.push(section(top.length === 1 ? "Your next fix" : "Your next fixes", list(top.map((c) => c.label))));
  const link = `${MARKETING_SITE_URL}/dashboard/website-seo`;
  const business = getPublicBusinessProfile();
  const unsubscribe = record.monthlyId ? monthlyUnsubscribeUrl(record.monthlyId) : `${MARKETING_SITE_URL}/dashboard/website-seo`;
  const html = [
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#0f172a;max-width:560px">`,
    `<p style="margin:0 0 6px">Here's your monthly website check for ${escapeHtml(after.finalUrl)}.</p>`,
    `<p style="margin:12px 0;font-size:22px;font-weight:700">Score: ${after.score} out of 100${changeWords ? ` <span style="font-size:15px;font-weight:400;color:#475569">(${escapeHtml(changeWords)})</span>` : ""}</p>`,
    ...parts,
    `<p style="margin:18px 0 14px"><a href="${escapeHtml(link)}" style="color:#13254a;font-weight:600">See every fix, with copy-paste text</a></p>`,
    `<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#64748b">You get this once a month because you checked your website on YPN USA. <a href="${escapeHtml(unsubscribe)}" style="color:#64748b">Stop these emails</a>.<br>${escapeHtml(business.name)}, ${escapeHtml(`${business.streetAddress}, ${business.locality}, ${business.region} ${business.postalCode}`)}</p>`,
    `</div>`,
  ].join("");
  const subject = before
    ? change === 0
      ? `Your website SEO score is ${after.score} this month`
      : `Your website SEO score is ${changeWords}: now ${after.score}`
    : `Your website SEO score this month: ${after.score}`;
  return { subject, html };
}

/**
 * Re-checks at most one due site and emails its officer. Returns 1 when an email went out.
 * The new report is saved even when the email can't be sent, so the dashboard stays current.
 */
export async function runDueMonthlyWebsiteChecks(
  now: Date = new Date(),
  send: typeof sendEmail = sendEmail,
  deps: RunDeps = {},
): Promise<number> {
  const hour = pacificHour(now);
  if (hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) return 0;
  const record = dueMonthlyCheck(now);
  if (!record || !record.email) return 0;
  const before = storedReport(record);
  let after: SeoReport;
  try {
    const context = contextForUser(record.userId, { city: record.city, state: record.state });
    after = await runWebsiteCheck(record.url, { mode: "full", context }, deps);
  } catch (error) {
    // Site down or unreachable: try again next month rather than every 5 minutes.
    writeDb((db) => {
      const r = db.websiteSeoChecks.find((item) => item.userId === record.userId);
      if (r) r.lastMonthlyAt = now.toISOString();
    });
    console.error("[website-seo] monthly re-check failed", error instanceof Error ? error.message : error);
    return 0;
  }
  const saved = saveWebsiteCheck(
    record.userId,
    { url: after.url, city: record.city, state: record.state, report: after, email: record.email, monthly: true },
    now.toISOString(),
  );
  const email = renderMonthlyEmail({ record: saved, before, after });
  const headers = saved.monthlyId
    ? { "List-Unsubscribe": `<${monthlyOneClickUrl(saved.monthlyId)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
    : undefined;
  try {
    const result = await send({ to: record.email, subject: email.subject, html: email.html, fromName: "Cerebro at YPN USA", headers });
    return result.sent ? 1 : 0;
  } catch (error) {
    console.error("[website-seo] monthly email failed", error instanceof Error ? error.message : error);
    return 0;
  }
}
