import Link from "next/link";
import type { Metadata } from "next";
import { SessionBar } from "@/components/session-bar";
import { CallRecords } from "@/components/voice/call-records";
import { requireSession } from "@/lib/auth";
import { CHANNEL_LABEL, parseVaultFilter, STATUS_LABEL, vaultViewFor, type VaultRow } from "@/lib/consent-vault-view";
import { planNameFor, requireFeatureOrError } from "@/lib/plan-features";
import { callsFor } from "@/lib/voice/call-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Consent records",
  robots: { index: false, follow: false },
};

const MAX_SHOWN = 100;

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles", timeZoneName: "short",
});

const field = "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-slate-900">{label}</dt>
      <dd className="mt-0.5 break-words text-slate-700">{children}</dd>
    </div>
  );
}

function RecordCard({ row }: { row: VaultRow }) {
  return (
    <li className="rounded-2xl border border-slate-200 bg-white">
      <details>
        <summary className="flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4">
          <span className="min-w-0">
            <span className="font-semibold">{row.borrower}</span>
            <span className="block text-sm text-slate-600">{dateFormat.format(new Date(row.at))}</span>
          </span>
          <span className="flex items-center gap-2 text-sm">
            <span className="text-slate-700">{CHANNEL_LABEL[row.channel]}</span>
            <span className={`rounded-full px-3 py-1 font-semibold ${row.granted ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"}`}>
              {row.granted ? "Said yes" : "Opted out"}
            </span>
          </span>
        </summary>
        <dl className="grid gap-4 border-t border-slate-100 px-5 py-4 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Detail label={row.granted ? "Exact wording shown" : "What was said or shown"}>{row.wording ?? "Not recorded"}</Detail>
          </div>
          <Detail label="How it was given">{row.source}</Detail>
          <Detail label="Page">{row.capturedOn ?? "Not recorded"}</Detail>
          <Detail label="IP address">{row.ipAddress ?? "Not recorded"}</Detail>
          <Detail label="Check">{STATUS_LABEL[row.status]}</Detail>
          {row.fingerprint ? (
            <div className="sm:col-span-2">
              <Detail label={`Fingerprint of record ${row.recordNumber}`}>
                <span className="break-all font-mono text-xs">{row.fingerprint}</span>
              </Detail>
            </div>
          ) : null}
        </dl>
      </details>
    </li>
  );
}

/** Who agreed to be contacted, when, how and to which wording: this loan officer's own borrowers only. */
export default async function ConsentVaultPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession("/dashboard/consent-vault");
  const filter = parseVaultFilter(await searchParams);
  const view = vaultViewFor({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" }, filter);
  const locked = view.total === 0 && requireFeatureOrError(session, "consent_vault") !== null;
  const query = new URLSearchParams({
    ...(filter.search ? { q: filter.search } : {}),
    ...(filter.channel ? { channel: filter.channel } : {}),
    ...(filter.answer ? { answer: filter.answer } : {}),
  }).toString();
  const problem = view.changed > 0 || !view.intact;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">
            Back to dashboard
          </Link>
          <SessionBar />
        </nav>

        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Consent records</h1>
          <p className="mt-2 text-slate-700">
            Every yes and every opt-out from your borrowers, saved on its own. If someone asks why you contacted a borrower, find
            them here and download the record.
          </p>
        </header>

        {locked ? (
          <section className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
            <h2 className="text-lg font-semibold">Part of the {planNameFor("consent_vault")} plan and higher</h2>
            <p className="mt-2 text-slate-700">Records start with your first borrower inquiry on a paid plan.</p>
            <Link href="/billing" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">
              See plans
            </Link>
          </section>
        ) : view.total === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold">No records yet</h2>
            <p className="mt-2 text-slate-700">The first one shows here when a borrower answers the consent question. You don&rsquo;t need to set anything up.</p>
          </section>
        ) : (
          <>
            <section className={`rounded-2xl border p-5 ${problem ? "border-rose-200 bg-rose-50" : view.unreadable ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`} aria-label="Record check">
              <h2 className="font-semibold">{problem ? "A record doesn't match its fingerprint" : view.unreadable ? `${view.unreadable} ${view.unreadable === 1 ? "record" : "records"} couldn't be checked` : "Records checked just now: no changes found"}</h2>
              <p className="mt-1 text-sm text-slate-700">
                {problem
                  ? "Something in the saved records was changed, or an entry is missing. Download your records now and contact support before relying on them."
                  : view.unreadable
                  ? "The exact wording saved with them can't be read right now, so we can't tell if it changed. The others show no changes. Please contact support."
                  : "Each new record gets a fingerprint linked to the one before it, so a later change shows up here. This makes the records tamper-evident. It is not legal advice or proof of compliance."}
              </p>
            </section>

            <form method="get" action="/dashboard/consent-vault" className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3">
              <label className="text-sm font-medium text-slate-800 sm:col-span-3">
                Find a borrower
                <input name="q" type="search" defaultValue={filter.search ?? ""} maxLength={80} autoComplete="off" placeholder="Name, email or phone" className={field} />
              </label>
              <label className="text-sm font-medium text-slate-800">
                Contact by
                <select name="channel" defaultValue={filter.channel ?? ""} className={field}>
                  <option value="">Any way</option>
                  {Object.entries(CHANNEL_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-800">
                Answer
                <select name="answer" defaultValue={filter.answer ?? ""} className={field}>
                  <option value="">Yes and no</option>
                  <option value="yes">Said yes</option>
                  <option value="no">Opted out</option>
                </select>
              </label>
              <div className="flex items-end">
                <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">
                  Search
                </button>
              </div>
            </form>

            <section aria-labelledby="vault-list">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="vault-list" className="text-lg font-semibold">
                  {view.rows.length === view.total ? `${view.total} ${view.total === 1 ? "record" : "records"}` : `${view.rows.length} of ${view.total} records`}
                </h2>
                {view.rows.length > 0 ? (
                  // A file download from an API route, not a page, so a plain link with `download`.
                  <a href={`/api/consent-vault/export${query ? `?${query}` : ""}`} download className="inline-flex min-h-11 items-center rounded-full border border-violet-700 px-5 text-sm font-semibold text-violet-800 hover:bg-violet-50">
                    Download these (CSV)
                  </a>
                ) : null}
              </div>
              {view.rows.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-slate-200 bg-white p-5 text-slate-700">
                  Nothing matches. <Link href="/dashboard/consent-vault" className="font-semibold text-violet-700 underline">Show all records</Link>
                </p>
              ) : (
                <ul className="mt-3 grid gap-3">{view.rows.slice(0, MAX_SHOWN).map((row) => <RecordCard key={row.id} row={row} />)}</ul>
              )}
              {view.rows.length > MAX_SHOWN ? <p className="mt-3 text-sm text-slate-600">Showing the newest {MAX_SHOWN}. The download has all {view.rows.length}.</p> : null}
            </section>
          </>
        )}
        <CallRecords calls={callsFor(session.sub)} />
      </div>
    </main>
  );
}
