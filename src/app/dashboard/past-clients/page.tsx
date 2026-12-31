import type { Metadata } from "next";
import Link from "next/link";
import { MarkButtons, MessageButtons, RemoveList } from "@/components/past-clients/client-actions";
import { AutoEmailSwitch } from "@/components/past-clients/auto-emails";
import { UploadList } from "@/components/past-clients/upload-list";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { formatUsPhone } from "@/lib/officer-profile";
import { AUTO_EMAIL_STATEMENT, dueClients, licensedStates, MAX_PER_DAY } from "@/lib/past-clients/auto-emails";
import { pastClientDraft } from "@/lib/past-clients/drafts";
import { readAgentOnboarding, readDb } from "@/lib/db";
import { EQUITY_PERCENT, RATE_GAP_POINTS } from "@/lib/past-clients/rules";
import { currentAverage, officerFor, pastClientList, pricesFor, searchPastClients, TEXT_NOTE, type PastClientView } from "@/lib/past-clients/store";
import { planNameFor, requireFeatureOrError } from "@/lib/plan-features";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Past clients",
  robots: { index: false, follow: false },
};

const MAX_SHOWN = 50;

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function facts(client: PastClientView): string {
  return [
    client.closeDate ? `Closed ${day.format(new Date(client.closeDate))}` : "",
    client.loanAmountUsd ? money.format(client.loanAmountUsd) : "",
    client.ratePct !== undefined ? `${client.ratePct}% in your file` : "",
  ].filter(Boolean).join(" · ");
}

function ClientCard({ client, locked = false }: { client: PastClientView; locked?: boolean }) {
  const draft = locked ? undefined : client.draft;
  const emailHref = client.emailOk && draft?.ok ? `mailto:${encodeURIComponent(client.email!)}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}` : undefined;
  const textHref = client.textPermission === "ok" && draft?.ok ? `sms:+1${client.phone}?&body=${encodeURIComponent(draft.text)}` : undefined;
  return (
    <li className="rounded-2xl border border-slate-200 bg-white">
      <details>
        <summary className="flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4">
          <span className="min-w-0">
            <span className="block break-words font-semibold">{client.name}</span>
            <span className="block text-sm text-slate-600">{facts(client) || client.address}</span>
          </span>
          <span className="flex flex-wrap gap-2">
            {(locked ? [] : client.reasons).map((reason) => <span key={reason} className="rounded-full bg-violet-100 px-3 py-1 text-sm font-medium text-violet-900">{reason}</span>)}
          </span>
        </summary>
        <div className="grid gap-4 border-t border-slate-100 px-5 py-4">
          {client.address ? <p className="text-sm text-slate-700">{client.address}</p> : null}
          {client.phone ? <p className="text-sm text-slate-700">Phone: <a href={`tel:+1${client.phone}`} className="font-semibold text-violet-700 underline">{formatUsPhone(client.phone)}</a></p> : null}
          {!locked && client.homeValue ? (
            <p className="text-sm text-slate-700">
              Home value: about <strong>{money.format(Math.round(client.homeValue.valueUsd / 1000) * 1000)}</strong>, from {client.homeValue.area} home prices through {client.homeValue.through}. An area
              estimate for you only, not an appraisal. It doesn&rsquo;t know about any second loan.
            </p>
          ) : null}
          {draft?.ok ? (
            <>
              <div>
                <p className="text-sm font-semibold">A message you can send</p>
                <p className="mt-2 whitespace-pre-line rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-800">{draft.body}</p>
              </div>
              <MessageButtons id={client.id} emailHref={emailHref} textHref={textHref} copy={draft.body} />
              <p className="text-sm text-slate-600">
                {client.email ? "" : "No email address in your file. "}
                {TEXT_NOTE[client.textPermission]}
              </p>
            </>
          ) : draft ? (
            <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">No message for this client: {draft.problem}</p>
          ) : null}
          <MarkButtons id={client.id} contacted={client.contactedRecently} canMark={!locked} />
        </div>
      </details>
    </li>
  );
}

/** A loan officer's own closed loans, with the ones worth a check-in first. Emails go out by themselves only when the officer turns them on here. */
export default async function PastClientsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession("/dashboard/past-clients");
  const locked = requireFeatureOrError(session, "past_clients") !== null;
  const [average, prices] = locked ? [null, undefined] : await Promise.all([currentAverage(), pricesFor(session.sub)]);
  const list = pastClientList({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" }, average, new Date(), prices);
  const { q } = await searchParams;
  const search = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 80) ?? "";
  const found = searchPastClients(list, search);
  const officer = officerFor(session.sub);
  const hasProfile = officer !== null;
  const account = readAgentOnboarding(session.sub);
  const autoOn = Boolean(account?.pastClientEmails);
  const states = licensedStates(account);
  const due = locked || !officer ? 0 : dueClients(readDb(), session.sub, list, states, new Date()).length;
  const sample = officer ? pastClientDraft({ borrowerName: "Sam", zipCode: undefined }, officer, { stopLink: true }) : null;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">Back to dashboard</Link>
          <SessionBar />
        </nav>

        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Past clients</h1>
          <p className="mt-2 text-slate-700">Upload your closed loans and see who is worth a call. {autoOn ? "Cerebro sends check-in emails for you." : "Nothing is sent unless you send it."}</p>
        </header>

        {locked ? (
          <section className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
            <h2 className="text-lg font-semibold">Part of the {planNameFor("past_clients")} plan and higher</h2>
            <p className="mt-2 text-slate-700">You can upload your list as soon as your plan includes it.</p>
            <Link href="/billing" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">See plans</Link>
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="upload">
            <h2 id="upload" className="text-lg font-semibold">{list.total ? `${list.total} ${list.total === 1 ? "client" : "clients"} on your list` : "Start with your list"}</h2>
            <p className="mb-4 mt-1 text-sm text-slate-700">
              A CSV file from your loan system or a spreadsheet. We read name, address, ZIP code, loan amount, rate, close date, home value at closing, loan-to-value, email and phone. Every other column is left out. Please don&rsquo;t include Social Security numbers.
            </p>
            <UploadList hasList={list.total > 0} />
          </section>
        )}

        {!locked && list.total > 0 && !hasProfile ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <h2 className="font-semibold text-amber-950">Add your name and NMLS ID to get messages</h2>
            <p className="mt-1 text-sm text-amber-900">Every mortgage message has to show them.</p>
            <Link href="/onboarding?step=profile" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">Complete my profile</Link>
          </section>
        ) : null}

        {!locked && list.total > 0 && officer && sample?.ok ? (
          <section aria-labelledby="auto" className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 id="auto" className="text-lg font-semibold">Let Cerebro check in for you{autoOn ? ": on" : ""}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-700">
              Cerebro emails the clients below who are worth a check-in, in your name, on weekdays between 9 AM and 4 PM. Replies come to {session.email}. Nobody gets more than one every six
              months, up to {MAX_PER_DAY} go out a day, and every email has an unsubscribe link.
            </p>
            {states.size === 0 ? (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                Add the states you&rsquo;re licensed in first. Cerebro only emails clients in those states.{" "}
                <Link href="/onboarding?step=profile" className="font-semibold underline">Add my states</Link>
              </p>
            ) : (
              <>
                <p className="mt-3 text-sm font-semibold text-slate-900">{due ? `${due} ${due === 1 ? "client is" : "clients are"} ready for one now.` : "No one is due for one right now."}</p>
                <details className="mt-2 text-sm">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-violet-700 underline">Read the email</summary>
                  <p className="mt-2 whitespace-pre-line rounded-xl bg-slate-50 p-4 leading-6 text-slate-800">{sample.body}</p>
                </details>
                <AutoEmailSwitch on={autoOn} statement={AUTO_EMAIL_STATEMENT} />
              </>
            )}
          </section>
        ) : null}

        {list.total > 0 ? (
          <section aria-labelledby="find" className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 id="find" className="text-lg font-semibold">Find a client</h2>
            <p className="mt-1 text-sm text-slate-700">Did someone ask not to be contacted? Find them here and mark it.</p>
            <form method="get" action="/dashboard/past-clients" className="mt-3 flex flex-wrap gap-3">
              <input name="q" type="search" defaultValue={search} maxLength={80} autoComplete="off" aria-label="Name, address, email or phone" placeholder="Name, address, email or phone" className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 px-3" />
              <button type="submit" className="inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800">Search</button>
            </form>
            {found.length ? <ul className="mt-3 grid gap-3">{found.slice(0, MAX_SHOWN).map((client) => <ClientCard key={client.id} client={client} locked={locked} />)}</ul> : null}
            {search && !found.length ? <p className="mt-3 text-sm text-slate-700">No one on your list matches, or they are already marked &ldquo;do not contact&rdquo;.</p> : null}
            {found.length > MAX_SHOWN ? <p className="mt-3 text-sm text-slate-600">Showing the first {MAX_SHOWN} of {found.length}. Type more of the name to narrow it down.</p> : null}
          </section>
        ) : null}

        {!locked && list.total > 0 ? (
          <section aria-labelledby="worth">
            <h2 id="worth" className="text-lg font-semibold">Worth a check-in ({list.worthACheckIn.length})</h2>
            <p className="mt-1 text-sm text-slate-700">
              {average
                ? `Shown when the rate in your file is at least ${RATE_GAP_POINTS} points above the ${average.ratePct}% U.S. 30-year average for ${day.format(new Date(average.date))} (Freddie Mac survey, from FRED), or when they have about ${EQUITY_PERCENT}% equity or more. `
                : `Today's average rate isn't available, so this only shows clients with about ${EQUITY_PERCENT}% equity or more. `}
              Add the home&rsquo;s value at closing to your file and equity is kept up to date with area home prices (Federal Housing Finance Agency, from FRED). This is for you only. It isn&rsquo;t a rate, an offer or a sign that anyone qualifies.
            </p>
            {list.worthACheckIn.length ? (
              <ul className="mt-3 grid gap-3">{list.worthACheckIn.slice(0, MAX_SHOWN).map((client) => <ClientCard key={client.id} client={client} />)}</ul>
            ) : (
              <p className="mt-3 rounded-2xl border border-slate-200 bg-white p-5 text-slate-700">No one right now.</p>
            )}
            {list.worthACheckIn.length > MAX_SHOWN ? <p className="mt-3 text-sm text-slate-600">Showing the first {MAX_SHOWN}. More appear as you reach out.</p> : null}
            {list.others ? <p className="mt-3 text-sm text-slate-600">{list.others} more on your list with no reason to call today.</p> : null}
          </section>
        ) : null}

        {!locked && list.contacted.length ? (
          <section aria-labelledby="contacted">
            <h2 id="contacted" className="text-lg font-semibold">Reached out in the last 90 days ({list.contacted.length})</h2>
            <ul className="mt-3 grid gap-3">{list.contacted.slice(0, MAX_SHOWN).map((client) => <ClientCard key={client.id} client={client} />)}</ul>
          </section>
        ) : null}

        {!locked && list.doNotContact.length ? (
          <section aria-labelledby="leave">
            <h2 id="leave" className="text-lg font-semibold">Do not contact ({list.doNotContact.length})</h2>
            <p className="mt-1 text-sm text-slate-700">{list.doNotContact.slice(0, MAX_SHOWN).map((client) => client.name).join(", ")}</p>
          </section>
        ) : null}

        {list.total > 0 ? (
          <section aria-labelledby="remove">
            <h2 id="remove" className="text-lg font-semibold">Remove your list</h2>
            <p className="mb-3 mt-1 text-sm text-slate-700">Deletes the clients you uploaded. Anyone who asked not to be contacted stays marked, so a new upload doesn&rsquo;t bring them back.</p>
            <RemoveList />
          </section>
        ) : null}
      </div>
    </main>
  );
}
