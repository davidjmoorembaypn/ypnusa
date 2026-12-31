import Link from "next/link";
import type { Metadata } from "next";
import { GbpPlaybookCard } from "@/components/gbp-playbook-card";
import { MarketingKitCard } from "@/components/marketing-kit/marketing-kit-card";
import { YourPlanCard } from "@/components/plan-step-ups";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { PhoneAlertsCard } from "@/components/pwa/phone-alerts-card";
import { VisibilityScoreCard } from "@/components/visibility-score-card";
import { requireSession } from "@/lib/auth";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { officerPagePath, publicOfficerPageForUser } from "@/lib/officer-profile";
import { MARKETING_SITE_URL } from "@/lib/site";
import { computeVisibilityScore } from "@/lib/visibility-score";

export const metadata: Metadata = {
  title: "More",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

interface Tool {
  href: string;
  title: string;
  description: string;
}

/** The few tools a loan officer opens on purpose. Cerebro brings up the rest when they're needed. */
const TOOLS: readonly Tool[] = [
  { href: "/portal/live-chats", title: "Live chats", description: "Borrowers talking with Cerebro on your page. Step in any time." },
  { href: "/dashboard/listings", title: "Free listings", description: "Google, Bing, Apple Maps, Yelp and 3 more, with every answer filled in." },
  { href: "/dashboard/google-profile", title: "Google profile kit", description: "Posts, review replies and your description, ready to copy." },
  { href: "/dashboard/website-seo", title: "Website check", description: "Score your own website for local search and get plain fixes." },
  { href: "/dashboard/past-clients", title: "Past clients", description: "Upload your closed loans and see who is worth a call." },
  { href: "/dashboard/consent-vault", title: "Consent records", description: "Who agreed to be contacted, when, and the wording they saw." },
  { href: "/dashboard/partners", title: "Agent partners", description: "Free market and payment pages that list a real estate agent beside you." },
  { href: "/dashboard/prequal-letters", title: "Prequalification letters", description: "See what a borrower told Cerebro, set the amount and issue your letter." },
  { href: "/dashboard/open-house", title: "Open house kit", description: "A page for the home with your payment example, plus a flyer to print." },
  { href: "/dashboard/flyer", title: "Open house flyer", description: "A flyer with your details and a code buyers can scan." },
  { href: "/onboarding", title: "Cerebro settings", description: "Your details, and whether Cerebro asks you before it emails borrowers." },
  { href: "/billing", title: "Plan and billing", description: "Your plan, payments and receipts." },
  { href: "/account", title: "Account", description: "Your email and sign-in." },
];

/** Still here and working, out of the way. */
const RARELY_NEEDED: readonly Omit<Tool, "description">[] = [
  { href: "/dashboard/activity", title: "Cerebro activity log" },
  { href: "/portal/crm", title: "Send leads to your CRM" },
  { href: "/dashboard/autopilot", title: "Website Autopilot" },
  { href: "/dashboard/territories", title: "ZIP code availability" },
  { href: "/dashboard/growth", title: "Compliance check for posts" },
  { href: "/dashboard/market-trend", title: "Market trend for your ZIP code" },
  { href: "/dashboard/life-events", title: "ZIP code area stats" },
  { href: "/dashboard/intelligence", title: "Quick templates" },
];

/** Operator pages (revenue, results, telemetry, website building blocks): listed for admins only. */
const ADMIN: readonly Omit<Tool, "description">[] = [
  { href: "/admin", title: "Admin" },
  { href: "/analytics", title: "Intake Telemetry" },
  { href: "/admin/revenue", title: "Revenue Breakdown" },
  { href: "/dashboard/results", title: "Results" },
  { href: "/portal/nurture", title: "Lead follow-up" },
  { href: "/dashboard/local-seo", title: "ZIP code pages and reviews" },
  { href: "/dashboard/funnels", title: "Funnel Builder" },
  { href: "/dashboard/conversion", title: "Conversion Insights" },
  { href: "/dashboard/borrower-intelligence", title: "Borrower Intelligence" },
  { href: "/dashboard/content", title: "Import website content" },
  { href: "/dashboard/silos", title: "Content Silos" },
];

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trialing: "Free trial",
  past_due: "Payment past due",
  canceled: "Canceled",
};

function LinkList({ items }: { items: readonly Omit<Tool, "description">[] }) {
  return (
    <ul className="grid gap-x-6 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={item.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-violet-700 underline hover:text-violet-900">
            {item.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const SUMMARY = "flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-5 py-4 [&::-webkit-details-marker]:hidden";

export default async function ToolsPage() {
  const session = await requireSession("/dashboard/tools");
  const entitlement = resolveEntitlement(session);
  const isAdmin = session.role === "admin";
  const borrowerPage = publicOfficerPageForUser(session.sub);
  const visibility = computeVisibilityScore({ userId: session.sub, email: session.email });

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">More</h1>
        <p className="mt-2 text-base text-slate-600">You don&rsquo;t need to check these. When one of them needs you, Cerebro puts it on Today.</p>

        {borrowerPage ? (
          <section
            id="borrower-page"
            aria-label="Your borrower page"
            className="mt-6 flex scroll-mt-28 flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-emerald-950">Your borrower page</h2>
              <p className="mt-1 break-all text-sm text-emerald-900">{`${MARKETING_SITE_URL}${officerPagePath(borrowerPage.slug)}`}</p>
              <p className="mt-1 text-sm text-emerald-900">Share it anywhere: requests started there go straight to you.</p>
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

        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {TOOLS.map((tool) => (
            <li key={tool.href}>
              <Link href={tool.href} className="block h-full rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-violet-300 hover:shadow">
                <span className="block text-base font-semibold">{tool.title}</span>
                <span className="mt-1 block text-sm text-slate-600">{tool.description}</span>
              </Link>
            </li>
          ))}
        </ul>

        <YourPlanCard tierId={entitlement.tier} statusLabel={isPaidEntitlement(entitlement) ? STATUS_LABEL[entitlement.status] : undefined} />
        <InstallAppCard />
        <PhoneAlertsCard />

        <details className="mt-6 rounded-2xl border border-slate-200 bg-white">
          <summary className={SUMMARY}>
            <span className="font-semibold">Full Google checklist</span>
            <span className="text-sm text-slate-600">
              {visibility.doneCount} of {visibility.totalCount} done
            </span>
          </summary>
          {/* The id sits inside, so a link to it opens the fold. */}
          <div id="local-checklist" className="scroll-mt-28 border-t border-slate-100 px-3 pb-5 sm:px-5">
            <VisibilityScoreCard score={visibility} chatAnchorId="cerebro-chat" />
            <GbpPlaybookCard />
          </div>
        </details>

        <div className="scroll-mt-28">
          <MarketingKitCard userId={session.sub} entitlement={entitlement} isAdmin={isAdmin} />
        </div>

        <details className="mt-6 rounded-2xl border border-slate-200 bg-white">
          <summary className={SUMMARY}>
            <span className="font-semibold">Rarely used tools</span>
          </summary>
          <div className="border-t border-slate-100 px-5 py-3">
            <LinkList items={RARELY_NEEDED} />
          </div>
        </details>

        {isAdmin ? (
          <section aria-labelledby="admin-tools" className="mt-6 rounded-2xl border border-slate-200 bg-white px-5 py-4">
            <h2 id="admin-tools" className="font-semibold">
              Admin
            </h2>
            <LinkList items={ADMIN} />
          </section>
        ) : null}
      </div>
    </main>
  );
}
