import Link from "next/link";
import type { CerebroWeek } from "@/lib/cerebro-week";

/** What Cerebro did this week beside what the officer did, so the work they skipped is visible. */
export function CerebroWeekCard({ week, myMoves }: { week: CerebroWeek; myMoves: number }) {
  if (week.total === 0) return null;
  const all = week.total + myMoves;
  const share = Math.max(8, Math.min(100, Math.round((week.total / all) * 100)));
  return (
    <section aria-labelledby="cerebro-week-title" className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="cerebro-week-title" className="text-lg font-semibold">
          Cerebro did {week.total} {week.total === 1 ? "thing" : "things"} for you this week
        </h2>
        <Link href="/dashboard/activity" className="text-sm font-semibold text-violet-700 underline">
          See each one
        </Link>
      </div>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-amber-300" aria-hidden>
        <div className="h-full bg-violet-600" style={{ width: `${myMoves === 0 ? 100 : share}%` }} />
      </div>
      <p className="mt-2 text-sm text-slate-700">
        Cerebro: {week.total}. You: {myMoves}.
      </p>
      <ul className="mt-2 space-y-1 text-sm text-slate-700">
        {week.lines.map((line) => (
          <li key={line.text}>
            <span className="font-semibold text-slate-900">{line.count}</span> {line.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
