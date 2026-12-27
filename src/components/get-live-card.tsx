import Link from "next/link";
import type { GetLiveSummary } from "@/lib/get-live";

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
const DATE = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/**
 * "Get live in 3 steps": the first thing a new paying loan officer sees on the dashboard.
 * Every step works today: the card never lists something that is not built yet.
 */
export function GetLiveCard({ summary, profileDone }: { summary: GetLiveSummary; /** Their name, NMLS ID and phone are already saved. */ profileDone: boolean }) {
  const { zip, nextCharge } = summary;
  const step1 =
    zip.kind === "locked"
      ? { done: true, title: "Your ZIP code is locked", text: `ZIP code ${zip.zip} is locked to you.`, link: null }
      : zip.kind === "needs_zip"
        ? { done: false, title: "Pick your ZIP code", text: "Your plan is paid, but no ZIP code is locked to you yet. Pick yours now so no one else can take it.", link: { href: "#pick-zip", label: "Pick my ZIP code" } }
        : {
            done: false,
            title: "Lock your ZIP code",
            text: `${zip.zip ? `ZIP code ${zip.zip} locks` : "Your ZIP code locks"} to you at your first payment. Until then another loan officer can still take it.`,
            link: { href: "/billing", label: "Pay now and lock it" },
          };

  return (
    <section aria-labelledby="get-live-title" className="mt-6 rounded-3xl border-2 border-violet-600 bg-white p-5 text-slate-900 shadow-sm sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-700">Welcome</p>
      <h2 id="get-live-title" className="mt-1 text-xl font-semibold">
        Get live in 3 steps
      </h2>
      <ol className="mt-4 space-y-3 text-sm">
        <li className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <span
            aria-hidden
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${step1.done ? "bg-emerald-700" : "bg-violet-700"}`}
          >
            {step1.done ? "✓" : "1"}
          </span>
          <div>
            <p className="font-semibold">{step1.title}{step1.done ? <span className="sr-only"> (done)</span> : null}</p>
            <p className="mt-0.5 text-slate-700">{step1.text}</p>
            {step1.link ? (
              <Link href={step1.link.href} className="mt-2 inline-flex rounded-full bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800">
                {step1.link.label}
              </Link>
            ) : null}
          </div>
        </li>
        <li className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${profileDone ? "bg-emerald-700" : "bg-violet-700"}`}>
            {profileDone ? "✓" : "2"}
          </span>
          <div>
            <p className="font-semibold">{profileDone ? "Your details are saved" : "Add your name, NMLS ID and phone"}{profileDone ? <span className="sr-only"> (done)</span> : null}</p>
            <p className="mt-0.5 text-slate-700">They show on your borrower page and in follow-up. New-borrower alerts come by email and on this dashboard.</p>
            <Link href="/onboarding?step=profile" className="mt-2 inline-flex min-h-11 items-center rounded-full border border-violet-300 bg-white px-4 text-sm font-semibold text-violet-800 hover:bg-violet-50">
              {profileDone ? "Change my details" : "Add my details"}
            </Link>
          </div>
        </li>
        <li className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-700 text-xs font-bold text-white">3</span>
          <div>
            <p className="font-semibold">See Cerebro answer a borrower</p>
            <p className="mt-0.5 text-slate-700">Open the demo and ask it what your borrowers ask you.</p>
            <Link href="/demo" className="mt-2 inline-flex min-h-11 items-center rounded-full border border-violet-300 bg-white px-4 text-sm font-semibold text-violet-800 hover:bg-violet-50">
              Open the demo
            </Link>
          </div>
        </li>
      </ol>
      {nextCharge ? (
        <p className="mt-4 text-sm text-slate-700">
          <span className="font-semibold text-slate-900">Your plan:</span> next charge about {DATE.format(nextCharge.on)} ({USD.format(nextCharge.cents / 100)}). Cancel anytime from{" "}
          <Link href="/billing" className="font-semibold text-violet-800 underline">Billing</Link>.
        </p>
      ) : null}
    </section>
  );
}
