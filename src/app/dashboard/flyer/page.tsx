import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/flyer/print-button";
import { SessionBar } from "@/components/session-bar";
import { COMARKETING_COMPLIANCE_NOTE } from "@/content/metro-realtor-comarketing";
import { requireSession } from "@/lib/auth";
import { readAgentOnboarding } from "@/lib/db";
import { buildFlyer, parseFlyerInput } from "@/lib/flyer";
import { formatUsPhone, publicOfficerPageForUser } from "@/lib/officer-profile";

export const metadata: Metadata = {
  title: "Open house flyer",
  description: "A printable flyer with your details and a QR code that sends borrowers to you.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Only the flyer prints: the menu, the form and the notes stay on screen. */
const PRINT_CSS = `
@page { size: letter portrait; margin: 0.5in; }
@media print {
  body * { visibility: hidden !important; }
  #flyer, #flyer * { visibility: visible !important; }
  #flyer { position: absolute; left: 0; top: 0; width: 100%; margin: 0; border: 0; box-shadow: none; }
}
`;

/** The blank margin a scanner needs around the code, in modules (the QR standard asks for 4). */
const QUIET_ZONE = 4;

const inputClass =
  "mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-200";

export default async function FlyerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession("/dashboard/flyer");
  const page = publicOfficerPageForUser(session.sub);
  const hasProfile = Boolean(readAgentOnboarding(session.sub)?.officerProfile?.nmlsId);
  const input = parseFlyerInput(await searchParams);
  const flyer = page ? buildFlyer(page, input) : null;
  const box = flyer?.ok ? flyer.qr.size + QUIET_ZONE * 2 : 0;

  return (
    <main className="min-h-full bg-slate-50 px-4 py-10 text-slate-900 sm:px-6 sm:py-12">
      <style>{PRINT_CSS}</style>
      <div className="mx-auto max-w-4xl">
        <header>
          <div className="flex items-center justify-between gap-3">
            <Link href="/dashboard" className="text-sm font-semibold text-violet-700">
              ← Dashboard
            </Link>
            <SessionBar />
          </div>
          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">For open houses and listings</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Open house flyer</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600">
            Print a one-page flyer with your name, NMLS ID and phone. Buyers scan the code with their phone and
            land on your intake form, so their questions come to you. Add the agent hosting the open house if you
            like.
          </p>
        </header>

        {!page ? (
          <section className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-lg font-semibold text-amber-950">
              {hasProfile ? "The flyer needs your ZIP code to be locked" : "First, add your name, NMLS ID and phone"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-amber-900">
              {hasProfile
                ? "A borrower who scans the code is sent to you only while your own page is live, and that starts with the first payment on a paid plan. Until then a flyer would send borrowers to a form that can't route them to you, so it isn't offered."
                : "The flyer prints the details in your profile and the disclosures that go with them."}
            </p>
            <Link
              href={hasProfile ? "/billing" : "/onboarding?step=profile"}
              className="mt-4 inline-flex rounded-full bg-violet-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-800"
            >
              {hasProfile ? "See plans" : "Complete my profile"}
            </Link>
          </section>
        ) : (
          <>
            <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="flyer-details">
              <h2 id="flyer-details" className="text-lg font-semibold">
                What goes on the flyer
              </h2>
              <p className="mt-1 text-sm text-slate-600">All four boxes are optional. Nothing here is saved.</p>
              <form method="get" action="/dashboard/flyer" className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-800 sm:col-span-2">
                  Property address or event line
                  <input name="address" defaultValue={input.address ?? ""} maxLength={80} autoComplete="off" className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-800">
                  Agent&rsquo;s name
                  <input name="partner" defaultValue={input.partnerName ?? ""} maxLength={60} autoComplete="off" className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-800">
                  Agent&rsquo;s brokerage
                  <input name="partnerCompany" defaultValue={input.partnerCompany ?? ""} maxLength={60} autoComplete="off" className={inputClass} />
                </label>
                <label className="text-sm font-medium text-slate-800">
                  Agent&rsquo;s license number
                  <input name="partnerLicense" defaultValue={input.partnerLicense ?? ""} maxLength={30} autoComplete="off" className={inputClass} />
                </label>
                <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
                  <button
                    type="submit"
                    className="inline-flex min-h-11 items-center rounded-full border border-violet-700 px-5 text-sm font-semibold text-violet-800 transition hover:bg-violet-50"
                  >
                    Update flyer
                  </button>
                  {flyer?.ok ? <PrintButton label="Print or save as PDF" /> : null}
                </div>
              </form>
            </section>

            {flyer && !flyer.ok ? (
              <section className="mt-6 rounded-3xl border border-rose-200 bg-rose-50 p-6" role="alert">
                <h2 className="text-lg font-semibold text-rose-950">Change this before printing</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-rose-900">
                  {flyer.problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {flyer?.ok ? (
              <section
                id="flyer"
                aria-label="Flyer preview"
                className="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center text-slate-900 shadow-sm sm:p-12"
              >
                <p className="text-sm font-semibold uppercase tracking-[0.25em] text-violet-800">Home financing</p>
                <p className="mx-auto mt-4 max-w-2xl text-balance text-4xl font-semibold leading-tight sm:text-5xl">{flyer.headline}</p>
                {flyer.address ? <p className="mt-4 text-xl font-medium text-slate-700">{flyer.address}</p> : null}

                <svg
                  role="img"
                  aria-label="QR code that opens the loan officer's intake form"
                  viewBox={`${-QUIET_ZONE} ${-QUIET_ZONE} ${box} ${box}`}
                  shapeRendering="crispEdges"
                  className="mx-auto mt-8 h-64 w-64 bg-white"
                >
                  <path d={flyer.qr.path} stroke="#000000" strokeWidth={1} fill="none" />
                </svg>
                <p className="mx-auto mt-4 max-w-md text-lg text-slate-700">{flyer.scanLine}</p>

                <div className="mx-auto mt-8 max-w-xl border-t border-slate-200 pt-6">
                  <p className="text-2xl font-semibold">{page.profile.fullName}</p>
                  <p className="mt-1 text-lg text-slate-700">
                    Mortgage loan officer{page.profile.company ? ` · ${page.profile.company}` : ""}
                  </p>
                  <p className="mt-1 text-lg font-medium">{formatUsPhone(page.profile.phone)}</p>
                  {flyer.partnerLine ? <p className="mt-4 text-base text-slate-700">{flyer.partnerLine}</p> : null}
                </div>

                <div className="mx-auto mt-8 max-w-2xl text-xs leading-5 text-slate-600">
                  {flyer.disclosures.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                  <p>{flyer.noQuoteLine}</p>
                </div>
              </section>
            ) : null}

            <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600 sm:p-6">
              <h2 className="text-base font-semibold text-slate-900">Before you hand it out</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Scan the code with your own phone first and check that the form opens with your name on it.</li>
                <li>
                  A buyer who scans it becomes your lead and appears under My borrowers. Their details are not sent
                  to the agent: the buyer agreed to hear from you, not from anyone else.
                </li>
                <li>The code works while your plan is active. If your plan ends, print a new flyer after it restarts.</li>
                <li>{COMARKETING_COMPLIANCE_NOTE}</li>
              </ul>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
