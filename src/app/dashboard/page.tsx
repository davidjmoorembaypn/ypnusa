import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { DashboardUpsell } from "@/components/upsell/dashboard-upsell";
import { ZipConflictBanner } from "@/components/upsell/zip-conflict-banner";
import { nearbyOpenZips, viewerPlanNeedingZip } from "@/lib/zip-availability";
import { FREE_DAILY_MESSAGE_LIMIT } from "@/lib/ai/chat-agent";
import { FREE_DAILY_ACTIONS } from "@/lib/free-tier";
import { upgradeOptions } from "@/lib/upgrade-options";
import { defaultFeedZip, viewerHoldsZip } from "@/lib/lead-feed";
import { GetLiveCard } from "@/components/get-live-card";
import { getLiveSummaryForPlan } from "@/lib/get-live";
import { WelcomeAfterPayment } from "@/components/welcome-after-payment";
import { CerebroBorrowerSample } from "@/components/cerebro-borrower-sample";
import { newestLivePlanForEmail } from "@/lib/accounts";
import { APP_THEME_COLOR } from "@/lib/pwa/theme";
import { TodayGame } from "@/components/moves/today-game";
import { CerebroWeekCard } from "@/components/moves/cerebro-week-card";
import { requireSession } from "@/lib/auth";
import { cerebroWeekFor } from "@/lib/cerebro-week";
import { readAgentOnboarding } from "@/lib/db";
import { gameFor, moveViewerFor } from "@/lib/moves";
import { trackerViewFor } from "@/lib/borrower-tracker";
import { LOAN_STAGE_LABEL, type LoanStage } from "@/lib/loan-stage";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { publicOfficerPageForUser } from "@/lib/officer-profile";
import { getPricingTier, isPricingTierId } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Today",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: APP_THEME_COLOR };

export const dynamic = "force-dynamic";

/** Stages shown on the dashboard's borrower summary, in loan order. */
const TRACKER_SUMMARY_STAGES: readonly LoanStage[] = [
  "new_lead",
  "contacted",
  "application",
  "processing",
  "underwriting",
  "clear_to_close",
  "closed",
];

const STARTER_PROMPTS = [
  "What needs me today?",
  "What did I miss?",
  "Follow up with my leads",
  "Get me listed",
] as const;

/** How long after a plan starts the dashboard greets the officer with next steps. */
const WELCOME_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

function startedRecently(startedAt: string, now: Date = new Date()): boolean {
  const started = Date.parse(startedAt);
  return Number.isFinite(started) && now.getTime() - started < WELCOME_WINDOW_MS;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function DashboardHubPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await requireSession("/dashboard");
  const params = await searchParams;
  const entitlement = resolveEntitlement(session);
  const paid = isPaidEntitlement(entitlement);
  const isAdmin = session.role === "admin";

  // requireTier (src/lib/entitlements.ts) and onboarding send people here as ?upgrade=<tier>.
  const upgradeParam = firstParam(params.upgrade);
  const upgradeTier = isPricingTierId(upgradeParam) && upgradeParam !== "free" ? getPricingTier(upgradeParam) : null;

  const plan = getPricingTier(entitlement.tier);
  const upsellOptions = upgradeOptions();
  // Admins see the paid experience (they're not a sales target).
  const upsellPaid = paid || isAdmin;
  const feedViewer = { userId: session.sub, email: session.email ?? "" };
  // A trial hasn't locked its ZIP code yet; any other paid plan arranges more ZIP codes with support.
  const upsellMode =
    isAdmin || viewerHoldsZip(feedViewer) ? "owner" : entitlement.status === "trialing" ? "trial" : paid ? "owner" : "free";
  const upsellZip = defaultFeedZip(feedViewer);
  // A paid plan with no ZIP code: its pick was taken first, or checkout carried no ZIP code at all.
  const planNeedingZip = viewerPlanNeedingZip(feedViewer);
  const zipConflict = planNeedingZip?.zipLockConflict ?? null;
  const tracker = trackerViewFor({ userId: session.sub, email: session.email, isAdmin });
  // Right after checkout: a plan that started in the last few days gets a welcome with next steps.
  const newestPlan = session.email ? newestLivePlanForEmail(session.email) : null;
  const welcomePlan = newestPlan && startedRecently(newestPlan.startedAt) ? newestPlan : null;
  const getLive = welcomePlan ? getLiveSummaryForPlan(welcomePlan.id) : null;
  const viewer = moveViewerFor(session);
  const game = gameFor(viewer);
  const week = cerebroWeekFor(viewer);
  const officerProfile = readAgentOnboarding(session.sub)?.officerProfile;
  const firstName = officerProfile?.fullName.trim().split(/\s+/)[0];

  return (
    <main className="min-h-full bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        {planNeedingZip ? (
          <div id="pick-zip" className="mb-6 scroll-mt-28">
            <ZipConflictBanner
              takenZip={zipConflict?.zip}
              nearby={zipConflict ? nearbyOpenZips(zipConflict.zip) : []}
              supportEmail={upsellOptions.supportEmail}
            />
          </div>
        ) : null}

        {upgradeTier && paid ? (
          <section
            aria-label="Upgrade"
            className="mb-6 flex flex-col gap-4 rounded-3xl border border-amber-300 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div>
              <h2 className="text-lg font-semibold text-amber-950">That page is part of the {upgradeTier.name} plan</h2>
              <p className="mt-1 text-sm text-amber-900">
                You&rsquo;re on {plan.name}. Upgrade to {upgradeTier.name} to open it.
              </p>
            </div>
            <Link
              href="/pricing"
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-violet-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-800"
            >
              See {upgradeTier.name}
            </Link>
          </section>
        ) : null}

        <TodayGame initial={game} firstName={firstName} />

        {/* Right after checkout, one card confirms the plan and ZIP code, not two. */}
        {getLive ? (
          <GetLiveCard summary={getLive} profileDone={Boolean(officerProfile)} />
        ) : welcomePlan ? (
          <WelcomeAfterPayment
            planId={welcomePlan.id}
            planName={getPricingTier(welcomePlan.tier).name}
            trialing={welcomePlan.trialing}
            zip={welcomePlan.claimedZips[0]}
            hasBorrowerPage={publicOfficerPageForUser(session.sub) !== null}
          />
        ) : null}

        <CerebroWeekCard week={week} myMoves={game.pay.progress.weekMoves} />

        {tracker.borrowers.length > 0 ? (
          <Link
            href="/dashboard/borrowers"
            aria-label="My borrowers"
            className="mt-5 block rounded-2xl border border-slate-200 bg-white p-5 hover:border-violet-300 hover:shadow"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-lg font-semibold">My borrowers</span>
              <span className="text-sm font-semibold text-violet-700 underline">Open</span>
            </span>
            <span className="mt-3 flex flex-wrap gap-2 text-sm">
              {TRACKER_SUMMARY_STAGES.filter((stage) => tracker.counts[stage] > 0).map((stage) => (
                <span key={stage} className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
                  {LOAN_STAGE_LABEL[stage]}: <span className="font-semibold">{tracker.counts[stage]}</span>
                </span>
              ))}
            </span>
          </Link>
        ) : null}

        <section id="cerebro-chat" aria-label="Cerebro" className="mt-6 scroll-mt-28">
          <AssistantChat
            mode="mlo_dashboard"
            title="Ask Cerebro to do it"
            placeholder="Try: I talked to Maria, remind me Friday"
            starterPrompts={STARTER_PROMPTS}
            compactWhenEmpty
          />
        </section>

        <DashboardUpsell
          part="cerebro"
          paid={upsellPaid}
          mode={upsellMode}
          defaultZip={upsellZip}
          options={upsellOptions}
          freeMessages={FREE_DAILY_MESSAGE_LIMIT}
          freeActions={FREE_DAILY_ACTIONS}
        />

        <DashboardUpsell
          part="feed"
          paid={upsellPaid}
          mode={upsellMode}
          defaultZip={upsellZip}
          options={upsellOptions}
          freeMessages={FREE_DAILY_MESSAGE_LIMIT}
          freeActions={FREE_DAILY_ACTIONS}
        />

        {upsellPaid ? null : <CerebroBorrowerSample />}

        <p className="mt-10 text-center text-sm text-slate-600">
          Looking for a tool?{" "}
          <Link href="/dashboard/tools" className="font-semibold text-violet-700 underline">
            See everything else
          </Link>
        </p>
      </div>
    </main>
  );
}
