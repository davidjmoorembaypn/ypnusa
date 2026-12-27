import Link from "next/link";
import type { Metadata } from "next";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { listCerebroActions, listAutopilotRuns, readDb } from "@/lib/db";
import { leadRunsViewFor } from "@/lib/lead-agent/run";
import { buildValueSummary, valueSummaryLines } from "@/lib/value-summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cerebro activity",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  // Same clock as the Messages page; the server itself runs on UTC.
  timeZone: "America/Los_Angeles",
  timeZoneName: "short",
});

function when(iso: string | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  return isNaN(t) ? "—" : dateFormat.format(new Date(t));
}

const ACTION_LABEL: Record<string, string> = {
  callback_request: "Callback request",
  follow_up_draft: "Follow-up email",
  nudge_draft: "Check-in",
  rate_alert_draft: "Rate alert",
  prequal_request: "Prequalification request",
  prequal_letter_draft: "Prequalification letter",
  review_request_draft: "Review request",
  past_client_checkin_draft: "Past client check-in",
  lead_pick_draft: "Cerebro's pick",
  social_post_draft: "Weekly social post",
  marketing_email_draft: "Weekly email",
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  sent:              { label: "Sent",           cls: "bg-emerald-100 text-emerald-800" },
  awaiting_approval: { label: "Waiting for you", cls: "bg-amber-100 text-amber-800" },
  approved:          { label: "Approved",       cls: "bg-sky-100 text-sky-800" },
  dismissed:         { label: "Dismissed",      cls: "bg-slate-100 text-slate-600" },
  held:              { label: "On hold",        cls: "bg-orange-100 text-orange-800" },
};

function Badge({ status }: { status: string }) {
  const b = STATUS_BADGE[status] ?? { label: status, cls: "bg-slate-100 text-slate-600" };
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${b.cls}`}>
      {b.label}
    </span>
  );
}

export default async function CerebroActivityPage() {
  const session = await requireSession("/dashboard/activity");
  const officer = officerForEmail(session.email);

  if (!officer) {
    return (
      <main className="min-h-full bg-slate-50 px-4 py-10 text-slate-900 sm:px-6 sm:py-12">
        <div className="mx-auto max-w-3xl">
          <nav className="mb-8 flex items-center justify-between text-sm">
            <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">← Back</Link>
            <SessionBar />
          </nav>
          <h1 className="text-3xl font-semibold">Cerebro activity</h1>
          <p className="mt-4 text-slate-700">
            Set up your loan officer profile first so Cerebro can track your activity.
          </p>
          <Link href="/onboarding" className="mt-4 inline-block rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
            Set up profile
          </Link>
        </div>
      </main>
    );
  }

  const db = readDb();
  const myLeadIds = new Set(
    db.borrowerLeads.filter((l) => l.assignedLoId === officer.id).map((l) => l.id),
  );
  const leadName = new Map(
    db.borrowerLeads
      .filter((l) => myLeadIds.has(l.id))
      .map((l) => [l.id, l.answers.name?.trim().split(/\s+/)[0] || "Borrower"]),
  );

  // Cerebro queue actions (drafts, sent items, holds) — most recent first, cap 100
  const actions = listCerebroActions(officer.id)
    .filter((a) => myLeadIds.has(a.borrowerLeadId) || a.borrowerLeadId.startsWith("weekly-marketing-"))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);

  // Automated borrower follow-up emails — most recent first, cap 50
  const followUps = db.followUps
    .filter((j) => myLeadIds.has(j.borrowerLeadId) && j.status === "sent")
    .sort((a, b) => (b.sentAt ?? b.scheduledAt ?? "").localeCompare(a.sentAt ?? a.scheduledAt ?? ""))
    .slice(0, 50);

  // Website autopilot runs — most recent first, cap 20
  const autopilotRuns = listAutopilotRuns(officer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);

  // Cerebro's daily lead picks, most recent first, cap 14. Empty unless that feature is switched on.
  const leadRuns = leadRunsViewFor(db, officer, 14);

  // This officer's own counts for the last 30 days.
  const valueSummary = buildValueSummary(db, officer);
  const valueLines = valueSummaryLines(valueSummary);

  const totalEvents = actions.length + followUps.length + autopilotRuns.length + leadRuns.length;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-10 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">
            ← Back to dashboard
          </Link>
          <SessionBar />
        </nav>

        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Cerebro activity</h1>
          <p className="mt-2 text-slate-700">
            Everything Cerebro drafted, sent, held, or changed on your behalf.
          </p>
        </header>

        {valueLines.length > 0 && (
          <section aria-labelledby="value-heading" className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
            <h2 id="value-heading" className="text-lg font-semibold">Your last {valueSummary.days} days with Cerebro</h2>
            <p className="mt-1 text-sm text-slate-700">Counted from your own account.</p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-800">
              {valueLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        {totalEvents === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <p className="text-slate-700">No activity yet. Cerebro starts working once borrowers come in and your plan is active.</p>
          </section>
        ) : (
          <>
            {/* Cerebro's lead picks */}
            {leadRuns.length > 0 && (
              <section aria-labelledby="picks-heading" className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 id="picks-heading" className="text-lg font-semibold">
                  Cerebro&apos;s picks
                  <span className="ml-2 text-sm font-normal text-slate-500">({leadRuns.length})</span>
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  The borrowers Cerebro thinks are most worth contacting, and why. Nothing is sent until you approve it.
                </p>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {leadRuns.map((run) => (
                    <li key={run.id} className="py-3">
                      <details>
                        <summary className="cursor-pointer">
                          <span className="font-medium">{run.summary}</span>
                          <span className="ml-2 text-xs text-slate-500">{when(run.createdAt)}</span>
                        </summary>
                        {run.picks.length === 0 ? (
                          <p className="mt-2 text-slate-600">No one stood out this time.</p>
                        ) : (
                          <ul className="mt-2 flex flex-col gap-2">
                            {run.picks.map((pick, index) => (
                              <li key={index} className="rounded-lg bg-slate-50 px-3 py-2">
                                <span className="font-medium">{pick.borrower}</span>
                                <span className="text-slate-700">: {pick.reason}</span>
                                <span className="block text-xs text-slate-600">{pick.note}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-right text-xs text-slate-400">
                  <Link href="/dashboard/approvals" className="text-violet-700 hover:text-violet-900">
                    Review the drafts →
                  </Link>
                </p>
              </section>
            )}

            {/* Drafts & sent messages */}
            {actions.length > 0 && (
              <section aria-labelledby="drafts-heading" className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 id="drafts-heading" className="text-lg font-semibold">
                  Drafts &amp; messages
                  <span className="ml-2 text-sm font-normal text-slate-500">({actions.length})</span>
                </h2>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {actions.map((action) => {
                    const isMarketing = action.borrowerLeadId.startsWith("weekly-marketing-");
                    const borrower = isMarketing ? "Marketing kit" : (leadName.get(action.borrowerLeadId) ?? "Borrower");
                    return (
                      <li key={action.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium">
                            {ACTION_LABEL[action.kind] ?? action.kind}
                            {" "}
                            <span className="font-normal text-slate-600">
                              {isMarketing ? "(weekly)" : `for ${borrower}`}
                            </span>
                          </span>
                          {action.subject && (
                            <span className="text-slate-500 text-xs">{action.subject}</span>
                          )}
                          <span className="text-slate-400 text-xs">{when(action.sentAt ?? action.createdAt)}</span>
                        </div>
                        <Badge status={action.status} />
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-right text-xs text-slate-400">
                  <Link href="/dashboard/approvals" className="text-violet-700 hover:text-violet-900">
                    Review items waiting for approval →
                  </Link>
                </p>
              </section>
            )}

            {/* Automated borrower follow-up emails */}
            {followUps.length > 0 && (
              <section aria-labelledby="followups-heading" className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 id="followups-heading" className="text-lg font-semibold">
                  Automated borrower emails
                  <span className="ml-2 text-sm font-normal text-slate-500">({followUps.length})</span>
                </h2>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {followUps.map((job) => (
                    <li key={job.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                      <span>
                        <span className="font-medium">{leadName.get(job.borrowerLeadId) ?? "Borrower"}</span>
                        <span className="ml-1 text-slate-600">— {job.plan ?? "follow-up"}</span>
                      </span>
                      <span className="text-slate-500 text-xs">{when(job.sentAt)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Website autopilot runs */}
            {autopilotRuns.length > 0 && (
              <section aria-labelledby="autopilot-heading" className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 id="autopilot-heading" className="text-lg font-semibold">
                  Website &amp; profile updates
                  <span className="ml-2 text-sm font-normal text-slate-500">({autopilotRuns.length})</span>
                </h2>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {autopilotRuns.map((run) => (
                    <li key={run.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                      <span>
                        <span className="font-medium capitalize">{run.pageType?.replace(/_/g, " ") ?? "Profile"}</span>
                        <span className="ml-1 text-slate-600">
                          — {run.autoAppliedCount ?? 0} applied, {run.needsApprovalCount ?? 0} waiting
                        </span>
                      </span>
                      <span className="text-slate-500 text-xs">{when(run.createdAt)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-right text-xs text-slate-400">
                  <Link href="/dashboard/autopilot" className="text-violet-700 hover:text-violet-900">
                    Review website changes →
                  </Link>
                </p>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
