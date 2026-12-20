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
import { YourPlanCard } from "@/components/plan-step-ups";
import { newestLivePlanForEmail } from "@/lib/accounts";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { PhoneAlertsCard } from "@/components/pwa/phone-alerts-card";
import { APP_THEME_COLOR } from "@/lib/pwa/theme";
import { VisibilityScoreCard } from "@/components/visibility-score-card";
import { GbpPlaybookCard } from "@/components/gbp-playbook-card";
import { MarketingKitCard } from "@/components/marketing-kit/marketing-kit-card";
import { computeVisibilityScore } from "@/lib/visibility-score";
import { requireSession } from "@/lib/auth";
import { LeadPathCard } from "@/components/lead-path-card";
import { leadPath } from "@/lib/lead-path";
import { trackerViewFor } from "@/lib/borrower-tracker";
import { LOAN_STAGE_LABEL, type LoanStage } from "@/lib/loan-stage";
import { officerForEmail, queueViewFor } from "@/lib/cerebro-queue";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { officerPagePath, publicOfficerPageForUser } from "@/lib/officer-profile";
import { getPricingTier, isPricingTierId } from "@/lib/pricing";
import { MARKETING_SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: APP_THEME_COLOR };

export const dynamic = "force-dynamic";

interface Section {
  href: string;
  title: string;
  description: string;
}

interface SectionGroup {
  id: string;
  title: string;
  sections: readonly Section[];
  /** Folded away by default: tools most loan officers never need. */
  folded?: boolean;
  /** Operator-only pages (revenue, results, telemetry): shown to admins only. */
  adminOnly?: boolean;
}

/** "All tools", grouped by what the loan officer is trying to do, most-used first. */
const SECTION_GROUPS: readonly SectionGroup[] = [
  {
    id: "found",
    title: "Get found by borrowers",
    sections: [
      {
        href: "/dashboard/listings",
        title: "Free business listings",
        description: "Get on Google, Bing, Apple Maps, Yelp and 3 more for free, with your details ready to copy.",
      },
      {
        href: "/dashboard/local-seo",
        title: "Google profile & reviews",
        description: "Your ZIP code pages and verified Google review connections.",
      },
      {
        href: "/dashboard/website-seo",
        title: "Website SEO check",
        description: "Score your own website for local search and get plain-words fixes you can paste in.",
      },
      {
        href: "/dashboard/autopilot",
        title: "Website Autopilot",
        description: "Draft website/profile improvements for your approval — nothing goes live without you.",
      },
      {
        href: "/dashboard/flyer",
        title: "Open house flyer",
        description: "Print a flyer with your details and a QR code that sends buyers to your intake form.",
      },
      {
        href: "/dashboard/territories",
        title: "ZIP code availability",
        description: "Which ZIP codes are open and what each one means for you.",
      },
    ],
  },
  {
    id: "work",
    title: "Work your leads",
    sections: [
      {
        href: "/dashboard/borrowers",
        title: "My borrowers",
        description: "Every borrower's loan stage, your notes and who to follow up with today.",
      },
      {
        href: "/dashboard/approvals",
        title: "Waiting for your OK",
        description: "Messages Cerebro drafted for your borrowers. Edit, approve or dismiss each one.",
      },
      {
        href: "/portal/live-chats",
        title: "Live chats",
        description: "Borrowers chatting with Cerebro on your page. Take over to reply yourself.",
      },
      {
        href: "/portal/appointments",
        title: "Appointments",
        description: "Calls Cerebro booked for you. Cancel one, or connect your Google Calendar.",
      },
      {
        href: "/portal/nurture",
        title: "Lead follow-up",
        description: "Borrowers Cerebro qualified, how follow-up is going, and which ones booked a call.",
      },
      {
        href: "/portal/crm",
        title: "Send leads to your CRM",
        description: "Send new leads to your CRM through Zapier, and bring status changes back.",
      },
      {
        href: "/dashboard/activity",
        title: "Cerebro activity",
        description: "Everything Cerebro drafted, sent, held, or changed on your behalf — the full log.",
      },
      {
        href: "/onboarding",
        title: "Cerebro settings",
        description: "Your goal, what Cerebro may do for you, its guardrails, and a safe test run.",
      },
    ],
  },
  {
    id: "marketing",
    title: "Marketing help",
    sections: [
      {
        href: "/dashboard/growth",
        title: "This week's best moves",
        description: "Your three best actions this week, plus a compliance check for your posts and emails.",
      },
      {
        href: "/dashboard#cerebro-chat",
        title: "Write posts and emails",
        description: "Ask Cerebro for a Google Business Profile post, a social post, an email or a text in your voice.",
      },
      {
        href: "/dashboard/google-profile",
        title: "Google Business Profile kit",
        description: "This week's post, review replies and your profile description, written for you to copy into Google.",
      },
      {
        href: "/dashboard/market-trend",
        title: "Market trend for your ZIP code",
        description: "How home lending changed year over year in the area around your ZIP code: purchase and refinance loans, plus FHA and VA where the records have them.",
      },
      {
        href: "/dashboard/life-events",
        title: "ZIP code area stats",
        description: "Public county and state statistics for a ZIP code, and a simple area score.",
      },
    ],
  },
  {
    id: "advanced",
    title: "Advanced tools (most loan officers can skip these)",
    folded: true,
    sections: [
      {
        href: "/dashboard/intelligence",
        title: "Quick templates",
        description: "Fill-in starting drafts for a post, an email or a page outline.",
      },
      {
        href: "/dashboard/funnels",
        title: "Funnel Builder",
        description: "Landing page, email sequence, and social posts from one pattern.",
      },
      {
        href: "/dashboard/conversion",
        title: "Conversion Insights",
        description: "ZIP code demand, life-event likelihood, and call-to-action performance.",
      },
      {
        href: "/dashboard/borrower-intelligence",
        title: "Borrower Intelligence",
        description: "What kind of borrower a visitor is, and how likely they are to sign up.",
      },
      {
        href: "/dashboard/content",
        title: "Import website content",
        description: "Turn website pages (HTML or Markdown) into reusable content patterns.",
      },
      {
        href: "/dashboard/silos",
        title: "Content Silos",
        description: "Content patterns grouped by topic, with funnel recommendations.",
      },
    ],
  },
  {
    id: "admin",
    title: "Admin",
    adminOnly: true,
    sections: [
      {
        href: "/analytics",
        title: "Intake Telemetry",
        description: "Completion rates, qualification mix, and follow-up pulses.",
      },
      {
        href: "/admin/revenue",
        title: "Revenue Breakdown",
        description: "Subscription tiers and territory claims.",
      },
      {
        href: "/dashboard/results",
        title: "Results",
        description: "Requests, trials and verified payments toward the goal.",
      },
    ],
  },
];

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
  "Help me get visible in my ZIP code",
  "Write my Google Business Profile post",
  "Draft a follow-up text for a new lead",
  "What should I do first?",
] as const;

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Free trial",
  past_due: "Payment past due",
  canceled: "Canceled",
  none: "",
};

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
  const statusLabel = STATUS_LABEL[entitlement.status] ?? "";
  const groups = SECTION_GROUPS.filter((group) => !group.adminOnly || isAdmin);
  const borrowerPage = publicOfficerPageForUser(session.sub);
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
  const queueOfficer = officerForEmail(session.email);
  const waitingOnYou = queueOfficer ? queueViewFor(queueOfficer).waiting.length : 0;
  const tracker = trackerViewFor({ userId: session.sub, email: session.email, isAdmin });
  // Right after checkout: a plan that started in the last few days gets a welcome with next steps.
  const newestPlan = session.email ? newestLivePlanForEmail(session.email) : null;
  const welcomePlan = newestPlan && startedRecently(newestPlan.startedAt) ? newestPlan : null;
  const getLive = welcomePlan ? getLiveSummaryForPlan(welcomePlan.id) : null;
  const path = leadPath({ ...session, status: entitlement.status });
  const visibility = computeVisibilityScore({ userId: session.sub, email: session.email });

  return (
    <main className="min-h-full bg-slate-50 px-4 py-10 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">YPN USA</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Dashboard</h1>
            <p className="mt-2 text-sm text-slate-600">
              Plan: <span className="font-semibold text-slate-900">{plan.name}</span>
              {paid && statusLabel ? <span className="text-slate-500"> · {statusLabel}</span> : null}
              {isAdmin ? <span className="text-slate-500"> · Admin</span> : null}
            </p>
            {path.next ? (
              <p className="mt-1 text-sm text-slate-600">Start with the step below. Each one brings borrowers to you sooner.</p>
            ) : null}
          </div>
        </header>

        {planNeedingZip ? (
          <div id="pick-zip" className="scroll-mt-28">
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
            className="mt-6 flex flex-col gap-4 rounded-3xl border border-amber-300 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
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

        {getLive ? <GetLiveCard summary={getLive} /> : null}

        <LeadPathCard path={path} chatAnchorId="cerebro-chat" />

        {welcomePlan ? (
          <WelcomeAfterPayment
            planId={welcomePlan.id}
            planName={getPricingTier(welcomePlan.tier).name}
            trialing={welcomePlan.trialing}
            zip={welcomePlan.claimedZips[0]}
            hasBorrowerPage={borrowerPage !== null}
          />
        ) : null}

        {waitingOnYou > 0 ? (
          <Link
            href="/dashboard/approvals"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-950 hover:border-amber-400"
          >
            <span className="font-semibold">
              {waitingOnYou} {waitingOnYou === 1 ? "message from Cerebro is" : "messages from Cerebro are"} waiting for your OK
            </span>
            <span className="text-sm font-semibold underline">Review now</span>
          </Link>
        ) : null}

        {tracker.borrowers.length > 0 ? (
          <Link
            href="/dashboard/borrowers"
            aria-label="My borrowers"
            className="mt-6 block rounded-2xl border border-slate-200 bg-white px-5 py-4 hover:border-violet-300 hover:shadow"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-lg font-semibold">My borrowers</span>
              {tracker.dueNow > 0 ? (
                <span className="rounded-full bg-rose-600 px-3 py-1 text-sm font-semibold text-white">
                  {tracker.dueNow} to follow up today
                </span>
              ) : (
                <span className="text-sm font-semibold text-violet-700 underline">Open</span>
              )}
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

        {borrowerPage ? (
          <section
            id="borrower-page"
            aria-label="Your borrower page"
            className="mt-6 flex flex-col gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-emerald-950">Your borrower page</h2>
              <p className="mt-1 break-all text-sm text-emerald-900">{`${MARKETING_SITE_URL}${officerPagePath(borrowerPage.slug)}`}</p>
              <p className="mt-1 text-xs text-emerald-800">Share it anywhere: requests started there go straight to you.</p>
            </div>
            <a
              href={officerPagePath(borrowerPage.slug)}
              target="_blank"
              rel="noopener noreferrer"
              data-funnel-event="site_preview_open"
              data-funnel-source="dashboard"
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
            >
              View my page<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </section>
        ) : null}

        {upsellPaid ? null : <CerebroBorrowerSample />}

        <DashboardUpsell
          part="cerebro"
          paid={upsellPaid}
          mode={upsellMode}
          defaultZip={upsellZip}
          options={upsellOptions}
          freeMessages={FREE_DAILY_MESSAGE_LIMIT}
          freeActions={FREE_DAILY_ACTIONS}
        />

        <section id="cerebro-chat" aria-label="Cerebro" className="mt-8 scroll-mt-28">
          <AssistantChat
            mode="mlo_dashboard"
            title="Cerebro — your AI marketing assistant"
            placeholder="Ask Cerebro anything about your market, leads, or marketing…"
            starterPrompts={STARTER_PROMPTS}
            compactWhenEmpty
          />
        </section>

        <DashboardUpsell
          part="feed"
          paid={upsellPaid}
          mode={upsellMode}
          defaultZip={upsellZip}
          options={upsellOptions}
          freeMessages={FREE_DAILY_MESSAGE_LIMIT}
          freeActions={FREE_DAILY_ACTIONS}
        />

        {/* One list first: the lead path at the top is the place to start. The longer Google
            checklist stays folded until that path is finished, so a new loan officer isn't shown
            two competing to-do lists. */}
        <details id="grow" open={path.next === null} className="group mt-10 scroll-mt-28 rounded-3xl border border-slate-200 bg-white">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block text-base font-semibold text-slate-900">Full Google checklist</span>
              <span className="mt-0.5 block text-sm text-slate-600">
                {visibility.doneCount} of {visibility.totalCount} done. For after the steps at the top of this page.
              </span>
            </span>
            <span className="text-sm font-semibold text-violet-700 underline group-open:hidden">Show</span>
            <span className="hidden text-sm font-semibold text-violet-700 underline group-open:inline">Hide</span>
          </summary>
          <div className="border-t border-slate-100 px-3 pb-5 sm:px-5">
            <div id="local-checklist" className="scroll-mt-28">
              <VisibilityScoreCard score={visibility} chatAnchorId="cerebro-chat" />
            </div>
            <GbpPlaybookCard />
          </div>
        </details>

        <MarketingKitCard userId={session.sub} entitlement={entitlement} isAdmin={isAdmin} />

        <h2 className="mt-12 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">Your plan and phone app</h2>
        <YourPlanCard tierId={entitlement.tier} statusLabel={paid ? statusLabel : undefined} />

        <InstallAppCard />
        <PhoneAlertsCard />

        <h2 id="all-tools" className="mt-12 scroll-mt-28 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
          All tools
        </h2>
        {groups.map((group) => {
          const grid = (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
              {group.sections.map((section) => (
                <Link
                  key={section.href}
                  href={section.href}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-violet-300 hover:shadow-lg sm:rounded-3xl sm:p-6"
                >
                  <h3 className="text-base font-semibold sm:text-lg">{section.title}</h3>
                  <p className="mt-1 text-sm text-slate-600 sm:mt-2">{section.description}</p>
                </Link>
              ))}
            </div>
          );
          return group.folded ? (
            <details key={group.id} className="mt-6">
              <summary className="cursor-pointer text-base font-semibold text-slate-700">{group.title}</summary>
              {grid}
            </details>
          ) : (
            <section key={group.id} aria-labelledby={`tools-${group.id}`} className="mt-6">
              <h3 id={`tools-${group.id}`} className="text-base font-semibold text-slate-800">
                {group.title}
              </h3>
              {grid}
            </section>
          );
        })}
      </div>
    </main>
  );
}
