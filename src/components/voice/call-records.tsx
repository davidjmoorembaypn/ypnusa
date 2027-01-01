import type { CallView } from "@/lib/voice/call-view";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles", timeZoneName: "short",
});

const SPEAKER = { borrower: "Caller", cerebro: "Cerebro", officer: "You" } as const;

/** Calls on this officer's Cerebro line: the notice each person heard, their answer, and what was said. */
export function CallRecords({ calls }: { calls: CallView[] }) {
  if (calls.length === 0) return null;
  return (
    <section aria-labelledby="call-records">
      <h2 id="call-records" className="text-lg font-semibold">Phone calls with Cerebro</h2>
      <p className="mt-1 text-sm text-slate-700">Written down by an AI service, so a word can be wrong. No audio is kept.</p>
      <ul className="mt-3 grid gap-3">
        {calls.map((call) => (
          <li key={call.id} className="rounded-2xl border border-slate-200 bg-white">
            <details>
              <summary className="flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4">
                <span className="min-w-0">
                  <span className="font-semibold">{call.who}</span>
                  <span className="block text-sm text-slate-600">{dateFormat.format(new Date(call.at))}</span>
                </span>
                <span className="text-sm text-slate-700">{call.outcome}</span>
              </summary>
              <div className="grid gap-4 border-t border-slate-100 px-5 py-4 text-sm">
                <div>
                  <h3 className="font-semibold">Notice they heard first</h3>
                  <p className="mt-0.5 text-slate-700">{call.disclosure}</p>
                </div>
                <div>
                  <h3 className="font-semibold">Their answer</h3>
                  <p className="mt-0.5 text-slate-700">{call.answer}</p>
                </div>
                {call.transcript.length > 0 ? (
                  <div>
                    <h3 className="font-semibold">What was said</h3>
                    <ol className="mt-1 grid gap-2">
                      {call.transcript.map((line) => (
                        <li key={line.id} className="break-words text-slate-700"><span className="font-semibold text-slate-900">{SPEAKER[line.from]}:</span> {line.content}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
