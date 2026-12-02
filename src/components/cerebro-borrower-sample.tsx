import Link from "next/link";

/**
 * A sample of what Cerebro does for a loan officer's borrowers, for accounts that don't have it
 * yet. Scripted, so it costs nothing and creates no lead. On a paid plan the real thing runs on
 * the officer's own borrower page.
 */
const SAMPLE: readonly { from: "borrower" | "cerebro"; text: string }[] = [
  { from: "borrower", text: "Hi, I'm looking to buy my first home. Can I get in with 3.5% down?" },
  {
    from: "cerebro",
    text: "Congratulations! An FHA loan allows 3.5% down. Two quick questions so your loan officer can give you real numbers: what price range are you looking at, and roughly what's your credit score?",
  },
  { from: "borrower", text: "Around $380,000, and my score is about 690." },
  {
    from: "cerebro",
    text: "Thanks. FHA is often a good fit there. Want a quick call with your loan officer to go over payments and pre-approval? Tuesday at 10 or Wednesday at 2?",
  },
  { from: "borrower", text: "Tuesday at 10 works." },
  { from: "cerebro", text: "You're booked for Tuesday at 10. I'll text you a short list of documents to have ready." },
];

export function CerebroBorrowerSample() {
  return (
    <section aria-labelledby="cerebro-sample-title" className="mt-8 rounded-3xl border border-violet-200 bg-white p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">Sample</p>
      <h2 id="cerebro-sample-title" className="mt-1 text-lg font-semibold">
        What Cerebro does for your borrowers
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        On a paid plan, Cerebro has conversations like this on your own borrower page, day and night, and books the ready
        borrowers onto your calendar.
      </p>
      <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 p-4">
        {SAMPLE.map((line, index) => (
          <p
            key={index}
            className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${
              line.from === "borrower" ? "ml-auto bg-violet-700 text-white" : "bg-white text-slate-800 shadow-sm"
            }`}
          >
            <span className="sr-only">{line.from === "borrower" ? "Borrower: " : "Cerebro: "}</span>
            {line.text}
          </p>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
        <p className="font-semibold">What lands in your dashboard and phone</p>
        <p className="mt-1">New lead · First-time buyer · FHA · about $380,000 · credit about 690 · call booked Tuesday 10 AM</p>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link
          href="/pricing"
          className="inline-flex items-center justify-center rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
        >
          Turn it on for my borrowers
        </Link>
        <Link
          href="/demo"
          className="inline-flex items-center justify-center rounded-full border border-violet-300 px-5 py-2.5 text-sm font-semibold text-violet-800 transition hover:bg-violet-50"
        >
          Try it yourself as a borrower
        </Link>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Sample conversation. Cerebro gives general information only and never promises approval or a rate.
      </p>
    </section>
  );
}
