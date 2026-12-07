import Link from "next/link";
import { getPricingTier, planStepUps, PUBLIC_UPGRADE_PATH, type PricingTierId } from "@/lib/pricing";

/** "What each step up adds": one column per upgrade, read from the same matrix as the pricing table. */
export function PlanStepUps({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const dark = tone === "dark";
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {planStepUps().map((step) => (
        <div
          key={step.to.id}
          className={`rounded-3xl border p-5 ${dark ? "border-white/10 bg-white/5" : "border-slate-200 bg-white"}`}
        >
          <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${dark ? "text-violet-300" : "text-violet-700"}`}>
            {step.from.name} → {step.to.name}
          </p>
          <p className={`mt-2 text-lg font-semibold ${dark ? "text-white" : "text-slate-900"}`}>
            {step.to.name} adds{" "}
            <span className={dark ? "text-white/60" : "text-slate-500"}>
              ({step.to.price}
              {step.to.cadence})
            </span>
          </p>
          <ul className={`mt-3 space-y-2 text-sm ${dark ? "text-white/80" : "text-slate-700"}`}>
            {step.adds.map((line) => (
              <li key={line} className="flex gap-2">
                <span aria-hidden className={dark ? "text-emerald-300" : "text-emerald-600"}>
                  +
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Dashboard card: the officer's plan, and exactly what the next plan up would add. */
export function YourPlanCard({ tierId, statusLabel }: { tierId: PricingTierId; statusLabel?: string }) {
  // Starter is a legacy plan; it sits between Free and Pro, so it upgrades to Pro like Free does.
  const pathIndex = PUBLIC_UPGRADE_PATH.indexOf(tierId === "starter" ? "free" : (tierId as (typeof PUBLIC_UPGRADE_PATH)[number]));
  const current = getPricingTier(tierId);
  const step = pathIndex >= 0 ? planStepUps()[pathIndex] : undefined;
  // Starter already holds a ZIP code, so moving up to Pro doesn't "add" one for them.
  const nextStep =
    step && tierId === "starter" ? { ...step, adds: step.adds.filter((line) => !line.startsWith("Exclusive ZIP code")) } : step;

  return (
    <section aria-labelledby="your-plan-title" className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="your-plan-title" className="text-lg font-semibold">
          Your plan: {current.name}
          {statusLabel ? <span className="text-sm font-normal text-slate-500"> · {statusLabel}</span> : null}
        </h2>
        <Link href="/pricing#compare" className="text-sm font-semibold text-violet-700 underline">
          Compare all plans
        </Link>
      </div>
      {nextStep ? (
        <>
          <p className="mt-3 text-sm text-slate-600">
            Moving up to <span className="font-semibold text-slate-900">{nextStep.to.name}</span> ({nextStep.to.price}
            {nextStep.to.cadence}) adds:
          </p>
          <ul className="mt-3 grid gap-2 text-sm text-slate-800 sm:grid-cols-2">
            {nextStep.adds.map((line) => (
              <li key={line} className="flex gap-2">
                <span aria-hidden className="text-emerald-600">
                  +
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/pricing"
            className="mt-4 inline-flex items-center justify-center rounded-full bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
          >
            See {nextStep.to.name}
          </Link>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-600">You&rsquo;re on our top plan: every feature is included.</p>
      )}
    </section>
  );
}
