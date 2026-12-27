import Link from "next/link";
import type { Metadata } from "next";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { NurturePipeline } from "@/components/portal/nurture-pipeline";
import { formatDateTime, formatUsd } from "@/lib/format";
import { buildNurtureDashboardForSession } from "@/lib/nurture-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function LeadNurturePortalPage() {
  const session = await requireSession("/portal/nurture");
  const dashboard = buildNurtureDashboardForSession(session);
  const metricCards = [
    ["Active AI conversations", dashboard.totals.activeConversations],
    ["Upcoming appointments", dashboard.totals.upcomingAppointments],
    ["Scheduled nurture touches", dashboard.totals.pendingTouches],
    ["Average lead score", dashboard.totals.averageScore],
  ] as const;

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-10 text-slate-900 md:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">
              MLO operations
            </p>
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
              Lead Nurture &amp; Appointments
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-slate-600">
              Monitor AI-qualified borrowers, outreach health, long-term nurture, and calendar
              conversions from one live ledger.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="w-fit rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              Back to YPN USA
            </Link>
            <SessionBar />
          </div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricCards.map(([label, value]) => (
            <article
              key={label}
              className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-xs uppercase tracking-[0.16em] text-slate-600">{label}</p>
              <p className="mt-4 text-4xl font-semibold">{value}</p>
            </article>
          ))}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Equity review requests</h2>
              <p className="mt-1 text-sm text-slate-600">
                Consented borrowers asking an MLO to review their self-reported estimate.
              </p>
            </div>
            <Link href="/tools/equity" className="text-sm font-semibold text-violet-700 hover:text-violet-900">
              Open borrower tool →
            </Link>
          </div>

          {dashboard.equityReviews.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-200 px-5 py-8 text-center text-sm text-slate-600">
              No equity review requests yet.
            </div>
          ) : (
            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {dashboard.equityReviews.slice(0, 6).map((review) => (
                <article key={review.evaluationId} className="rounded-2xl bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{review.borrowerName}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        ZIP code {review.zip} · {formatDateTime(review.createdAt)}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                      {review.estimatedLtvPct}% LTV
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate-600">Estimated equity</dt>
                      <dd className="mt-1 font-semibold">{formatUsd(review.estimatedEquityUsd)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Cash-out illustration</dt>
                      <dd className="mt-1 font-semibold">{formatUsd(review.illustrativeCashOutUsd)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 md:p-6">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Calendar connections</h2>
              <p className="text-sm text-slate-600">
                Google Calendar and Microsoft create live video meetings; Calendly hands off to
                its hosted booking page.
              </p>
            </div>
            <span className="w-fit rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">
              Real-time sync
            </span>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {dashboard.calendarConnections.map((connection) => (
              <article
                key={connection.officerId}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{connection.officerName}</p>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      connection.connected ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                    aria-label={connection.connected ? "Connected" : "Needs configuration"}
                  />
                </div>
                <p className="mt-2 text-xs uppercase tracking-[0.15em] text-slate-600">
                  {connection.provider} · {connection.timeZone}
                </p>
              </article>
            ))}
          </div>
        </section>

        <NurturePipeline rows={dashboard.rows} />
      </div>
    </main>
  );
}
