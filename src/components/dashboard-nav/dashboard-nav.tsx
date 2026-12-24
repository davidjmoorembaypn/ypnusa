"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export interface DashboardNavItem {
  href: string;
  label: string;
  /** Path prefixes that mark this item as the current page. */
  match: string[];
  /** Only the page itself, not the pages under it. */
  exact?: boolean;
  badge?: number;
}

/**
 * The menu on every signed-in loan officer page: the same links in the same place, a way
 * back to the public site, the plan you're on, and Sign out. Five
 * links, so on a phone they all fit in one row.
 */
export function DashboardNav({
  items,
  email,
  planLabel,
  showUpgrade,
}: {
  items: DashboardNavItem[];
  email: string;
  planLabel: string;
  showUpgrade: boolean;
}) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  // The most specific match wins, so /dashboard/borrowers lights up "Borrowers", not "More".
  const active = items
    .map((item) => ({ item, length: Math.max(0, ...item.match.filter((prefix) => pathname === prefix || (!item.exact && pathname.startsWith(`${prefix}/`))).map((p) => p.length)) }))
    .filter((entry) => entry.length > 0)
    .sort((a, b) => b.length - a.length)[0]?.item.href;

  async function signOut() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error(`Logout failed with HTTP ${response.status}.`);
    } catch (error) {
      console.error("[dashboard-nav] Logout request failed.", error);
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 text-slate-900 backdrop-blur [color-scheme:light]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2 font-semibold" aria-label="YPN USA dashboard home">
            <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-700 text-sm font-bold text-white">
              Y
            </span>
            <span className="hidden sm:inline">YPN USA</span>
          </Link>
          <span className="truncate rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700" title={email}>
            {planLabel}
          </span>
          {showUpgrade ? (
            <Link href="/pricing" className="hidden shrink-0 text-xs font-semibold text-violet-700 underline sm:inline">
              Upgrade
            </Link>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/"
            className="inline-flex rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <span className="sm:hidden">Site</span>
            <span className="hidden sm:inline">ypnus.com</span>
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-400 hover:text-slate-900"
          >
            Sign out
          </button>
        </div>
      </div>
      <nav aria-label="Dashboard" className="mx-auto max-w-5xl overflow-x-auto px-2 sm:px-4">
        {/* All five fit across a phone; a waiting badge on a very narrow one scrolls. */}
        <ul className="flex justify-between pb-2 sm:justify-start sm:gap-1">
          {items.map((item) => {
            const current = item.href === active;
            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold transition sm:gap-1.5 sm:px-3 sm:text-sm ${
                    current ? "bg-violet-700 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                  {item.badge ? (
                    <span
                      className={`rounded-full px-1.5 text-xs ${current ? "bg-white/25 text-white" : "bg-amber-400 text-amber-950"}`}
                      aria-label={`${item.badge} waiting`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
