import type { Metadata } from "next";
import Link from "next/link";
import { SessionBar } from "@/components/session-bar";
import { listAccounts } from "@/lib/admin-accounts";
import { requireAdminSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Accounts",
  robots: { index: false, follow: false },
};

function when(iso: string | null): string {
  if (!iso) return "never";
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "unknown" : at.toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium" });
}

/** Every loan officer account, searchable by email, name or ZIP code. Owner only. */
export default async function AdminAccountsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireAdminSession("/admin/accounts");
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 100) ?? "";
  const rows = listAccounts(q);
  const shown = rows.slice(0, 200);

  return (
    <main className="min-h-full bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 sm:py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <Link href="/admin" className="font-semibold text-cyan-700 hover:text-teal-600">Owner dashboard</Link>
          <SessionBar />
        </nav>
        <header>
          <h1 className="text-2xl font-semibold">Accounts</h1>
          <p className="mt-1 text-sm text-slate-600">Every loan officer who has signed up or paid. Open one to see its plan, ZIP codes and leads, or to change it.</p>
        </header>

        <form className="flex flex-wrap gap-2 text-sm" action="/admin/accounts">
          <input name="q" defaultValue={q} placeholder="Search by email, name or ZIP code" aria-label="Search accounts" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" className="rounded-full bg-slate-900 px-4 py-2 font-semibold text-white">Search</button>
          {q ? <Link href="/admin/accounts" className="rounded-full border border-slate-300 px-4 py-2 font-semibold">Clear</Link> : null}
        </form>

        <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">ZIP codes</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3">Last sign-in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/accounts/${encodeURIComponent(row.id)}`} className="font-semibold text-cyan-700 hover:text-teal-600 break-all">{row.email}</Link>
                    {row.name ? <div className="text-slate-500">{row.name}</div> : null}
                    {row.suspended ? <span className="mt-1 inline-block rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">Suspended</span> : null}
                    {row.role === "admin" ? <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">Admin</span> : null}
                  </td>
                  <td className="px-4 py-3">{row.plan}{row.planStatus === "trialing" ? " (trial)" : ""}</td>
                  <td className="px-4 py-3">{row.zips.length ? row.zips.join(", ") : "None"}</td>
                  <td className="px-4 py-3">{when(row.createdAt)}</td>
                  <td className="px-4 py-3">{when(row.lastLoginAt)}</td>
                </tr>
              ))}
              {shown.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-slate-500">{q ? "No account matches that search." : "No accounts yet."}</td></tr>
              ) : null}
            </tbody>
          </table>
        </section>
        {rows.length > shown.length ? <p className="text-sm text-slate-500">Showing the newest {shown.length} of {rows.length}. Search to narrow it down.</p> : null}
      </div>
    </main>
  );
}
