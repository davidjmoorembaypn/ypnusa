import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SessionBar } from "@/components/session-bar";
import { requireAdminSession } from "@/lib/auth";
import { StoreNotDurableError } from "@/lib/db";
import {
  PRIVACY_COLLECTIONS,
  PrivacyLookupError,
  erasePrivacyData,
  lookupPrivacyData,
  type PrivacyCollection,
} from "@/lib/privacy-requests";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy requests",
  robots: { index: false, follow: false },
};

const LABELS: Record<PrivacyCollection, string> = {
  borrowerLeads: "Leads",
  sessions: "Intake forms",
  chatSessions: "Cerebro chats",
  crmLeads: "Pipeline entries",
  loAlerts: "Loan officer alerts",
  followUps: "Follow-up messages",
  appointments: "Appointments",
  cerebroActions: "Cerebro drafts",
  crmDeliveries: "CRM sends",
  propertyEvaluations: "Home value checks",
  pastClients: "Past-client list entries",
  voiceCalls: "Phone calls with Cerebro",
  agentShares: "Details shared with an open house agent",
  neighborhoodWatches: "Monthly neighborhood emails",
  analyticsEvents: "Activity events",
  consents: "Consent records",
};

function query(email: string, phone: string) {
  const params = new URLSearchParams();
  if (email) params.set("email", email);
  if (phone) params.set("phone", phone);
  return params.toString();
}

async function eraseAction(formData: FormData) {
  "use server";
  await requireAdminSession("/admin/privacy");
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE") {
    redirect(`/admin/privacy?${query(email, phone)}&error=confirm`);
  }
  let removed = 0;
  try {
    removed = erasePrivacyData({ email, phone }).total;
  } catch (error) {
    if (error instanceof PrivacyLookupError) redirect(`/admin/privacy?error=lookup`);
    if (error instanceof StoreNotDurableError) redirect(`/admin/privacy?${query(email, phone)}&error=disk`);
    throw error;
  }
  redirect(`/admin/privacy?erased=${removed}`);
}

export default async function AdminPrivacyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminSession("/admin/privacy");
  const params = await searchParams;
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const email = one("email");
  const phone = one("phone");
  const error = one("error");
  const erased = one("erased");

  let match: ReturnType<typeof lookupPrivacyData> | null = null;
  let lookupProblem = "";
  if (email || phone) {
    try {
      match = lookupPrivacyData({ email, phone });
    } catch (problem) {
      if (problem instanceof PrivacyLookupError) lookupProblem = problem.message;
      else throw problem;
    }
  }

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/admin" className="font-semibold text-cyan-700 hover:text-teal-600">
            Back to owner dashboard
          </Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-2xl font-semibold">Privacy requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            When a borrower asks what you hold about them, or asks you to delete it, look them up here. The privacy policy
            promises an answer within 45 days.
          </p>
        </header>

        {erased ? (
          <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            Done: {erased} records deleted. Their request not to be contacted is kept. Backup copies age out within 90 days.
          </p>
        ) : null}
        {error === "confirm" ? (
          <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Nothing was deleted. Type DELETE in the box to confirm.
          </p>
        ) : null}
        {error === "disk" ? (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            The delete could not be saved to disk, so it may come back after a restart. Try again in a minute.
          </p>
        ) : null}

        <form method="get" className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            Email
            <input name="email" type="email" defaultValue={email} className="rounded-md border border-slate-300 px-3 py-2" />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm font-medium">
            Phone
            <input name="phone" type="tel" defaultValue={phone} className="rounded-md border border-slate-300 px-3 py-2" />
          </label>
          <button type="submit" className="rounded-md bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800">
            Look up
          </button>
        </form>

        {lookupProblem ? <p role="alert" className="text-sm text-red-700">{lookupProblem}</p> : null}

        {match ? (
          <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="text-lg font-semibold">
              {match.total === 0 ? "Nothing found for this person." : `${match.total} records found`}
            </h2>
            {match.total > 0 ? (
              <>
                <table className="w-full text-sm">
                  <tbody>
                    {PRIVACY_COLLECTIONS.filter((name) => match.ids[name].length > 0).map((name) => (
                      <tr key={name} className="border-t border-slate-100">
                        <td className="py-1.5">{LABELS[name]}</td>
                        <td className="py-1.5 text-right font-medium">{match.ids[name].length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <a
                  href={`/api/admin/privacy/export?${query(email, phone)}`}
                  className="self-start rounded-md border border-cyan-700 px-4 py-2 text-sm font-semibold text-cyan-800 hover:bg-cyan-50"
                >
                  Download a copy
                </a>
                <form action={eraseAction} className="flex flex-col gap-2 border-t border-slate-200 pt-4">
                  <input type="hidden" name="email" value={email} />
                  <input type="hidden" name="phone" value={phone} />
                  <p className="text-sm text-slate-700">
                    Deleting removes everything above for good. Their request not to be contacted is kept, with no name,
                    email or phone. Loan officers, accounts and paid plans are never touched.
                  </p>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Type DELETE to confirm
                    <input name="confirm" autoComplete="off" className="max-w-xs rounded-md border border-slate-300 px-3 py-2" />
                  </label>
                  <button type="submit" className="self-start rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800">
                    Delete this person&rsquo;s data
                  </button>
                </form>
              </>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  );
}
