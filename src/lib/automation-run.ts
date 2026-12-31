import { processDueFollowUps } from "@/lib/automation";
import { processDueCrmDeliveries } from "@/lib/integrations/crm/link";
import { processMloDrip } from "@/lib/mlo-drip";
import { sendDueOfficerRecaps } from "@/lib/officer-recap";
import { sendDueValueSummaries } from "@/lib/value-summary";
import { runCerebroWeeklyMarketing } from "@/lib/cerebro-weekly-run";
import { runPastClientCheckIns } from "@/lib/past-client-checkins";
import { runPastClientEmails } from "@/lib/past-clients/auto-emails";
import { recordDueSnapshotsSafely } from "@/lib/lead-agent/snapshot";
import { runDueNeighborhoodAlerts } from "@/lib/neighborhood-alerts";
import { runDueMonthlyWebsiteChecks } from "@/lib/website-seo/monthly";
import { fetchPageSpeed } from "@/lib/website-seo/run";
import { logApiError } from "@/lib/http";

/**
 * The follow-up run: everything that is due, once. Called every 5 minutes by the site's own clock
 * (src/lib/email-schedule.ts), and by POST /api/automation/process.
 */
export async function runScheduledAutomation() {
  const summary = await processDueFollowUps();
  const crm = await processDueCrmDeliveries();
  // The free-account email series for loan officers (off unless MLO_DRIP_ENABLED=true). Counts only.
  const mloDrip = await processMloDrip();
  // Morning catch-up email for each paid loan officer: new borrowers, stage changes, items waiting
  // for their approval, and today's appointments. Goes out once per officer between 7–11 AM their
  // time, only on days with something in it (src/lib/officer-recap.ts).
  const officerRecaps = await sendDueOfficerRecaps();
  // Monthly "what Cerebro did for you" email: each officer's own counts for the last 30 days,
  // once a month. Off unless CEREBRO_VALUE_SUMMARY_ENABLED=true (src/lib/value-summary.ts).
  // Never fails the whole run.
  const valueSummaries = await sendDueValueSummaries().catch((error) => {
    logApiError("/api/automation/process value-summaries", error);
    return 0;
  });
  // Weekly per-officer marketing drafts: a social post, GBP update and nurture email queued for
  // the officer's approval. Runs at most once per officer per ISO calendar week.
  // Off unless CEREBRO_WEEKLY_RUN_ENABLED=true (src/lib/cerebro-weekly-run.ts).
  const weeklyRun = await runCerebroWeeklyMarketing();
  // Check-ins with past clients, six months after closing and on each anniversary: drafts for
  // the officer's approval only. Off unless PAST_CLIENT_CHECKINS_ENABLED=true
  // (src/lib/past-client-checkins.ts).
  const pastClientCheckIns = runPastClientCheckIns();
  // Check-in emails to the closed loans an officer uploaded, for officers who turned them on at
  // /dashboard/past-clients. Weekdays in their working hours (src/lib/past-clients/auto-emails.ts).
  const pastClientEmails = await runPastClientEmails().catch((error) => {
    logApiError("/api/automation/process past-client-emails", error);
    return 0;
  });
  // Day-7 readiness snapshot on each new lead, kept for the learned lead score. It sends and
  // shows nothing and has no setting; a failure is logged and never fails the run
  // (src/lib/lead-agent/snapshot.ts).
  const leadSnapshots = recordDueSnapshotsSafely(new Date(), undefined, (error) =>
    logApiError("/api/automation/process lead-snapshots", error),
  );
  // Monthly website SEO re-check: at most one officer's site per run, 8 AM to 6 PM Pacific,
  // with a short score email (src/lib/website-seo/monthly.ts). Never fails the whole run.
  const websiteSeoMonthly = await runDueMonthlyWebsiteChecks(new Date(), undefined, {
    pageSpeed: (url) => fetchPageSpeed(url, 20_000),
  }).catch((error) => {
    logApiError("/api/automation/process website-seo-monthly", error);
    return 0;
  });
  // "Watch my neighborhood": at most one email per run, 8 AM to 6 PM Pacific, only to people who
  // confirmed. Off unless NEIGHBORHOOD_ALERTS=on (src/lib/neighborhood-alerts.ts).
  const neighborhoodAlerts = await runDueNeighborhoodAlerts().catch((error) => {
    logApiError("/api/automation/process neighborhood-alerts", error);
    return 0;
  });
  return { ...summary, crmDeliveries: crm, mloDrip, officerRecaps, valueSummaries, weeklyRun, pastClientCheckIns, pastClientEmails, leadSnapshots, websiteSeoMonthly, neighborhoodAlerts };
}
