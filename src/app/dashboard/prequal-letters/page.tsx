import type { Metadata } from "next";
import Link from "next/link";
import { FLYER_PRINT_CSS } from "@/components/flyer/flyer-sheet";
import { PrintButton } from "@/components/flyer/print-button";
import { LetterForm } from "@/components/prequal/letter-form";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { officerForEmail } from "@/lib/cerebro-queue";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { issuedLetters, letterCandidates, MAX_LETTER } from "@/lib/prequal-letter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Prequalification letters",
  robots: { index: false, follow: false },
};

/** Only the letter prints, the same way only the flyer does. */
const LETTER_PRINT_CSS = FLYER_PRINT_CSS.replaceAll("#flyer", "#letter");

const button = "inline-flex min-h-11 items-center rounded-full bg-violet-700 px-5 text-sm font-semibold text-white hover:bg-violet-800";
const textLink = "inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 underline hover:text-violet-900";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });
const day = (iso: string) => (Number.isNaN(Date.parse(iso)) ? "" : dateFormat.format(new Date(iso)));

/** What the borrower said, a letter drafted around the officer's own number, and the officer's decision. */
export default async function PrequalLettersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession("/dashboard/prequal-letters");
  const params = await searchParams;
  const locked = session.role !== "admin" && !isPaidEntitlement(resolveEntitlement(session));
  const officer = officerForEmail(session.email);
  const ready = Boolean(officer?.nmlsId?.trim());
  const letters = officer ? issuedLetters(officer) : [];
  const borrowers = officer && ready && !locked ? letterCandidates(officer) : [];
  // Looked up by id, not in the lists above: those hold only the newest.
  const letter = officer && one(params.letter) ? issuedLetters(officer, one(params.letter))[0] : undefined;
  const chosen = !letter && officer && ready && !locked && one(params.lead) ? letterCandidates(officer, one(params.lead))[0] : undefined;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <style>{LETTER_PRINT_CSS}</style>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">Back to dashboard</Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-3xl font-semibold tracking-tight">Prequalification letters</h1>
          <p className="mt-2 text-slate-700">See what a borrower told Cerebro, set the amount yourself, then edit and issue the letter. Cerebro never decides who qualifies.</p>
        </header>

        {letter ? (
          <section aria-labelledby="issued">
            <h2 id="issued" className="text-xl font-semibold">Your letter for {letter.borrower}</h2>
            <p className="mt-1 text-sm text-slate-700">Issued by you on {day(letter.issuedAt)}. It hasn&apos;t been sent to anyone. Save a copy for your records.</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              <PrintButton label="Print or save as PDF" />
              {letter.email ? (
                <a href={`mailto:${encodeURIComponent(letter.email)}?subject=${encodeURIComponent("Your prequalification letter")}&body=${encodeURIComponent("Hi,\n\nYour prequalification letter is attached. Call me with any questions.\n")}`} className={textLink}>
                  Email {letter.borrower}
                </a>
              ) : null}
              <Link href="/dashboard/prequal-letters" className={textLink}>All letters</Link>
            </div>
            {letter.email ? <p className="mt-2 text-sm text-slate-600">The email opens in your own mail app. Attach the PDF before you send it.</p> : null}
            <article id="letter" className="mt-6 whitespace-pre-wrap break-words rounded-2xl border border-slate-200 bg-white p-6 text-base leading-7 shadow-sm sm:p-12">{letter.text}</article>
          </section>
        ) : locked ? (
          <section className="rounded-2xl border border-violet-200 bg-violet-50 p-6">
            <h2 className="text-lg font-semibold">Part of every paid plan</h2>
            <p className="mt-2 text-slate-700">Turn a borrower&apos;s chat with Cerebro into a letter you review and issue.</p>
            <Link href="/billing" className={`mt-4 ${button}`}>See plans</Link>
          </section>
        ) : !ready ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-950">First, add your name and NMLS ID</h2>
            <p className="mt-2 text-sm text-amber-900">Every letter has to show them.</p>
            <Link href="/onboarding?step=profile" className={`mt-4 ${button}`}>Complete my profile</Link>
          </section>
        ) : chosen ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="borrower">
            <h2 id="borrower" className="text-xl font-semibold">{chosen.name}</h2>
            <h3 className="mt-4 text-sm font-semibold text-slate-800">What they told Cerebro</h3>
            <p className="text-sm text-slate-600">Their own words. Nothing here has been checked, and it isn&apos;t what they qualify for.</p>
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {chosen.facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-slate-600">{fact.label}</dt>
                  <dd className="break-words font-medium">{fact.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 border-t border-slate-200 pt-6">
              <LetterForm key={chosen.leadId} leadId={chosen.leadId} program={chosen.program} maxLength={MAX_LETTER} />
            </div>
            <Link href="/dashboard/prequal-letters" className={`mt-4 ${textLink}`}>Pick someone else</Link>
          </section>
        ) : (
          <section aria-labelledby="borrowers">
            <h2 id="borrowers" className="text-lg font-semibold">{borrowers.length ? "Who is the letter for?" : "No home buyers yet"}</h2>
            {borrowers.length ? (
              <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                {borrowers.map((item) => (
                  <li key={item.leadId}>
                    <Link href={`/dashboard/prequal-letters?lead=${encodeURIComponent(item.leadId)}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-violet-50">
                      <span className="font-semibold">{item.name}</span>
                      <span className="text-sm text-slate-600">{item.askedAt ? `Asked for a letter ${day(item.askedAt)}` : "Buying a home"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-slate-700">When someone who wants to buy a home talks with Cerebro on your page, they show up here.</p>
            )}
          </section>
        )}

        {!letter && !chosen && letters.length ? (
          <section aria-labelledby="letters">
            <h2 id="letters" className="text-lg font-semibold">Letters you issued</h2>
            <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {letters.map((item) => (
                <li key={item.id}>
                  <Link href={`/dashboard/prequal-letters?letter=${encodeURIComponent(item.id)}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-violet-50">
                    <span className="font-semibold">{item.borrower}</span>
                    <span className="text-sm text-slate-600">{day(item.issuedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="text-sm leading-6 text-slate-600">
          <p>Marketing technology only — not a commitment to lend. YPN USA is not a lender or broker, and Cerebro never quotes a rate or makes a credit decision.</p>
          <p className="mt-1">If you decide not to issue a letter someone asked for, check with your company about whether they are owed a written notice.</p>
        </footer>
      </div>
    </main>
  );
}
