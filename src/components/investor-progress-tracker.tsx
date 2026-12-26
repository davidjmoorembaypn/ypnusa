import { SEED_STATUS, TRACKER_UNAVAILABLE } from "@/content/investors";
import { getInvestorProgress } from "@/lib/investor-progress";

const usd = (dollars: number) => `$${dollars.toLocaleString("en-US")}`;
const CARD = "rounded-2xl border border-slate-200 bg-white p-4";

/** Rendered on the server from live totals (see @/lib/investor-progress). Two columns on phones, so it never scrolls sideways. */
export function InvestorProgressTracker() {
  const progress = getInvestorProgress();
  return (
    <section aria-labelledby="progress" className="mt-14">
      <h2 id="progress" className="text-2xl font-semibold tracking-tight sm:text-3xl">Progress Tracker</h2>
      {progress ? (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Paying subscribers", progress.payingSubscribers.toLocaleString("en-US")],
              ["Monthly recurring revenue", usd(progress.monthlyRevenueDollars)],
              ["Exclusive ZIP codes claimed", progress.exclusiveZipCodesClaimed.toLocaleString("en-US")],
            ].map(([label, value]) => (
              <div key={label} className={CARD}>
                <dt className="text-sm text-slate-600">{label}</dt>
                <dd className="mt-1 text-2xl font-bold">{value}</dd>
              </div>
            ))}
            <div className={CARD}>
              <dt className="text-sm text-slate-600">Seed allocation</dt>
              <dd className="mt-1 text-sm font-semibold">{SEED_STATUS}</dd>
            </div>
          </dl>
          <div className={`mt-3 ${CARD}`}>
            <p className="flex justify-between gap-4 text-sm">
              <span>Progress to {usd(progress.milestoneDollars)} a month in recurring revenue</span>
              <span className="font-semibold">{progress.milestonePercent}%</span>
            </p>
            <div role="progressbar" aria-label="Progress to the monthly recurring revenue milestone" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.milestonePercent} className="mt-1 h-2 rounded-full bg-slate-200">
              <div className="h-2 rounded-full bg-violet-700" style={{ width: `${progress.milestonePercent}%` }} />
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">The {usd(progress.milestoneDollars)} a month milestone is a scenario model, not a guarantee.</p>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            Last updated <time dateTime={progress.lastUpdated}>{new Date(progress.lastUpdated).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "America/Los_Angeles" })}</time>
          </p>
        </>
      ) : (
        <p className={`mt-6 ${CARD}`}>{TRACKER_UNAVAILABLE}</p>
      )}
    </section>
  );
}
