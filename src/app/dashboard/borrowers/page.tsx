import Link from "next/link";
import type { Metadata } from "next";
import { BorrowerTracker } from "@/components/portal/borrower-tracker";
import { SessionBar } from "@/components/session-bar";
import { requireSession } from "@/lib/auth";
import { trackerViewFor } from "@/lib/borrower-tracker";
import { requireFeatureOrError } from "@/lib/plan-features";
import { LOAN_STAGE_HINT, LOAN_STAGE_LABEL, LOAN_STAGES } from "@/lib/loan-stage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My borrowers",
  robots: { index: false, follow: false },
};

/** Every borrower routed to this loan officer, with the loan stage each one is at. */
export default async function BorrowersPage() {
  const session = await requireSession("/dashboard/borrowers");
  const view = trackerViewFor({ userId: session.sub, email: session.email, isAdmin: session.role === "admin" });
  const stages = LOAN_STAGES.map((stage) => ({ id: stage, label: LOAN_STAGE_LABEL[stage], hint: LOAN_STAGE_HINT[stage] }));

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/dashboard" className="font-semibold text-violet-700 hover:text-violet-900">
            Back to dashboard
          </Link>
          <SessionBar />
        </nav>

        <header>
          <h1 className="text-3xl font-semibold tracking-tight">My borrowers</h1>
          <p className="mt-2 text-slate-700">
            Every borrower sent to you shows here on its own. Tap a stage to move a loan along, add a note, and pick a day
            to follow up. Cerebro&rsquo;s welcome emails stop by themselves once a loan reaches Application.
          </p>
        </header>

        <BorrowerTracker initial={view} stages={stages} canExport={requireFeatureOrError(session, "calendar_and_crm") === null} />
      </div>
    </main>
  );
}
