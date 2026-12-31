import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SessionBar } from "@/components/session-bar";
import {
  MAX_NAME_LENGTH,
  MAX_REASON_LENGTH,
  confirmNmlsId,
  getAccountDetail,
  markSignInLinkFailed,
  reactivateAccount,
  recordSignInLinkSent,
  renameAccount,
  suspendAccount,
  type AdminAccountResult,
} from "@/lib/admin-accounts";
import { requireAdminSession } from "@/lib/auth";
import { StoreNotDurableError, readDb } from "@/lib/db";
import { formatUsdFromCents } from "@/lib/format";
import { getSiteOrigin } from "@/lib/request-host";
import { nmlsLookupUrl } from "@/lib/nmls-lookup";
import { sendSignInEmail } from "@/lib/sign-in-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

function when(iso: string | null | undefined): string {
  if (!iso) return "never";
  const at = new Date(iso);
  return Number.isNaN(at.getTime())
    ? "unknown"
    : at.toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" });
}

const ACTION_WORDS: Record<string, string> = {
  rename: "Name changed",
  suspend: "Suspended",
  reactivate: "Reactivated",
  send_sign_in_link: "Sign-in link sent",
  check_nmls_id: "NMLS ID checked",
};

function back(id: string, message: string): never {
  redirect(`/admin/accounts/${encodeURIComponent(id)}?msg=${encodeURIComponent(message.slice(0, 300))}`);
}

/** Runs one owner change, turning a failed disk save into a plain message instead of a crash. */
function attempt(id: string, run: () => AdminAccountResult): never {
  let result: AdminAccountResult;
  try {
    result = run();
  } catch (error) {
    if (error instanceof StoreNotDurableError) back(id, "Nothing was changed: the change couldn't be saved. Try again in a minute.");
    throw error;
  }
  back(id, result.message);
}

async function rename(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const session = await requireAdminSession(`/admin/accounts/${encodeURIComponent(id)}`);
  attempt(id, () => renameAccount(id, String(formData.get("name") ?? ""), session.email));
}

async function suspend(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const session = await requireAdminSession(`/admin/accounts/${encodeURIComponent(id)}`);
  if (formData.get("confirm") !== "yes") back(id, "Tick the box to confirm, then press Suspend again.");
  attempt(id, () => suspendAccount(id, String(formData.get("reason") ?? ""), session.email));
}

async function reactivate(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const session = await requireAdminSession(`/admin/accounts/${encodeURIComponent(id)}`);
  attempt(id, () => reactivateAccount(id, session.email));
}

async function confirmNmls(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const session = await requireAdminSession(`/admin/accounts/${encodeURIComponent(id)}`);
  attempt(id, () => confirmNmlsId(id, String(formData.get("nmlsId") ?? ""), session.email));
}

async function sendLink(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const session = await requireAdminSession(`/admin/accounts/${encodeURIComponent(id)}`);
  const account = readDb().accounts.find((item) => item.id === id);
  if (!account) back(id, "That account doesn't exist.");
  if (account.suspendedAt) back(id, "Reactivate the account first: a suspended account can't sign in.");
  // Logged before sending, so no link goes out without a saved record of who sent it.
  let auditId: string | null = null;
  try {
    auditId = recordSignInLinkSent(id, session.email);
  } catch (error) {
    if (error instanceof StoreNotDurableError) back(id, "Nothing was sent: the record of it couldn't be saved. Try again in a minute.");
    throw error;
  }
  const result = await sendSignInEmail(account.email, "/dashboard", await getSiteOrigin());
  if (!result.ok || !result.sent) {
    if (auditId) markSignInLinkFailed(auditId);
    if (!result.ok) {
      back(id, result.code === "RATE_LIMITED" ? "This email already got 5 sign-in links this hour. Try again later." : "That email address isn't valid.");
    }
    // The link itself is never shown here: it would let whoever sees this page sign in as them.
    back(id, "The email couldn't be sent just now, so no link went out. Try again shortly.");
  }
  back(id, `Sign-in link emailed to ${account.email}. It works for 15 minutes.`);
}

const card = "rounded-xl border border-slate-200 bg-white p-5";

/** One loan officer account: plan, ZIP codes, leads, history, and the owner's changes. */
export default async function AdminAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const { id } = await params;
  await requireAdminSession(`/admin/accounts/${encodeURIComponent(id)}`);
  const { msg } = await searchParams;
  const detail = getAccountDetail(id);
  if (!detail) notFound();
  const { account, officer, subscriptions, leads, audit } = detail;
  const payingLive = subscriptions.some((subscription) => subscription.live && subscription.status === "active");

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap gap-4 font-semibold">
            <Link href="/admin" className="text-cyan-700 hover:text-teal-600">Owner dashboard</Link>
            <Link href="/admin/accounts" className="text-cyan-700 hover:text-teal-600">All accounts</Link>
          </div>
          <SessionBar />
        </nav>

        <header>
          <h1 className="break-all text-2xl font-semibold">{account.email}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {account.name ?? "No name"} · {account.plan}{account.planStatus === "trialing" ? " (trial)" : ""} · joined {when(account.createdAt)} ·
            last sign-in {when(account.lastLoginAt)}
          </p>
          {account.suspended ? (
            <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
              Suspended {when(account.suspendedAt)}{account.suspendedReason ? `: ${account.suspendedReason}` : ""}. They can&rsquo;t sign in.
            </p>
          ) : null}
        </header>
        {msg ? <p className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-sm font-medium">{msg.slice(0, 300)}</p> : null}

        <section className={card}>
          <h2 className="text-lg font-semibold">Plan and ZIP codes</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {subscriptions.map((subscription, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-semibold">{subscription.addon ? "Extra ZIP code" : subscription.tier}</span>{" "}
                  · {subscription.live ? subscription.status : "ended"}
                  {subscription.monthlyPriceCents !== null ? ` · ${formatUsdFromCents(subscription.monthlyPriceCents)}/mo` : ""}
                  {" "}· since {when(subscription.startedAt)}
                  {subscription.zips.length ? ` · ZIP ${subscription.zips.join(", ")}` : ""}
                </span>
                {subscription.stripeCustomerId ? (
                  <a
                    href={`https://dashboard.stripe.com/customers/${encodeURIComponent(subscription.stripeCustomerId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-cyan-700 hover:text-teal-600"
                  >
                    Open in Stripe
                  </a>
                ) : null}
              </li>
            ))}
            {subscriptions.length === 0 ? <li className="py-2 text-slate-500">Free account: no plan and no ZIP code.</li> : null}
          </ul>
          <p className="mt-3 text-xs text-slate-500">Refunds, cancelling a plan and card changes happen in Stripe. Its updates show here on their own.</p>
        </section>

        {officer ? (
          <section className={card}>
            <h2 className="text-lg font-semibold">NMLS ID</h2>
            <p className="mt-2 text-sm">
              {officer.fullName}, NMLS #{officer.nmlsId}
              {officer.checkedAt ? ` · checked ${when(officer.checkedAt)}` : ""}
            </p>
            {officer.checkedAt ? null : (
              <form action={confirmNmls} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <input type="hidden" name="id" value={account.id} />
                <input type="hidden" name="nmlsId" value={officer.nmlsId} />
                <a href={nmlsLookupUrl(officer.nmlsId)} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-700 underline hover:text-teal-600">
                  Look it up on NMLS Consumer Access
                </a>
                <button type="submit" className="rounded-full bg-slate-900 px-4 py-2 font-semibold text-white">The name matches</button>
              </form>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Once you confirm it, their pages give the ID to search engines and AI assistants. If they change their name or ID, it needs checking again.
            </p>
          </section>
        ) : null}

        <section className={card}>
          <h2 className="text-lg font-semibold">Leads</h2>
          <p className="mt-2 text-sm">{leads.total} borrower lead(s) in total, {leads.last30Days} in the last 30 days.</p>
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">Change this account</h2>

          <form action={rename} className="mt-4 flex flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="id" value={account.id} />
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-semibold">Name</span>
              <input name="name" defaultValue={account.name ?? ""} maxLength={MAX_NAME_LENGTH} className="rounded-lg border border-slate-300 px-3 py-2" />
            </label>
            <button type="submit" className="rounded-full bg-slate-900 px-4 py-2 font-semibold text-white">Save name</button>
          </form>

          {!account.suspended ? (
            <form action={sendLink} className="mt-5 border-t border-slate-100 pt-5 text-sm">
              <input type="hidden" name="id" value={account.id} />
              <p className="font-semibold">Sign-in link</p>
              <p className="mt-1 text-slate-500">Emails them a one-time link to sign in, for when they can&rsquo;t find theirs.</p>
              <button type="submit" className="mt-2 rounded-full border border-slate-300 px-4 py-2 font-semibold">Email a sign-in link</button>
            </form>
          ) : null}

          {account.role === "admin" ? (
            <p className="mt-5 border-t border-slate-100 pt-5 text-sm text-slate-500">This is an admin account, so it can&rsquo;t be suspended here.</p>
          ) : account.suspended ? (
            <form action={reactivate} className="mt-5 border-t border-slate-100 pt-5 text-sm">
              <input type="hidden" name="id" value={account.id} />
              <p className="font-semibold">Reactivate</p>
              <p className="mt-1 text-slate-500">Lets them sign in again.</p>
              <button type="submit" className="mt-2 rounded-full bg-slate-900 px-4 py-2 font-semibold text-white">Reactivate account</button>
            </form>
          ) : (
            <form action={suspend} className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-5 text-sm">
              <input type="hidden" name="id" value={account.id} />
              <p className="font-semibold">Suspend</p>
              <p className="text-slate-500">
                Signs them out at once and stops them signing in. Their data, plan and ZIP codes stay as they are, and you can reactivate any time.
              </p>
              {payingLive ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  They have a paid plan. Suspending does not stop their Stripe billing: cancel or pause it in Stripe if they shouldn&rsquo;t be charged.
                </p>
              ) : null}
              <label className="flex flex-col gap-1">
                <span>Reason (only you see this)</span>
                <input name="reason" maxLength={MAX_REASON_LENGTH} className="rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="confirm" value="yes" />
                <span>Yes, suspend {account.email}</span>
              </label>
              <div>
                <button type="submit" className="rounded-full bg-rose-700 px-4 py-2 font-semibold text-white">Suspend account</button>
              </div>
            </form>
          )}
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold">History</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {audit.map((entry) => (
              <li key={entry.id} className="py-2">
                <span className="font-medium">{ACTION_WORDS[entry.action] ?? entry.action}</span>
                {entry.detail ? `: ${entry.detail}` : ""}
                <span className="text-slate-500"> · {when(entry.at)} · by {entry.actorEmail}</span>
              </li>
            ))}
            {audit.length === 0 ? <li className="py-2 text-slate-500">No changes by you yet.</li> : null}
          </ul>
        </section>
      </div>
    </main>
  );
}
