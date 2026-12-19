"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/admin", "Overview"],
  ["/admin/leads", "Leads & chats"],
  ["/admin/zips", "ZIP codes"],
  ["/admin/sponsors", "Sponsors"],
  ["/admin/cerebro-settings", "Cerebro settings"],
  ["/admin/site", "Banner & switches"],
  ["/admin/accounts", "Accounts"],
  ["/admin/revenue", "Revenue"],
  ["/admin/cerebro", "Cerebro activity"],
  ["/admin/scarcity-alerts", "ZIP code alerts"],
  ["/admin/privacy", "Privacy requests"],
  ["/admin/log", "Change log"],
] as const;

/** The owner menu on every /admin page. Scrolls sideways on a phone. */
export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Owner menu" className="sticky top-0 z-30 overflow-x-auto border-b border-slate-200 bg-white">
      <ul className="mx-auto flex max-w-6xl gap-1 px-2 text-sm font-semibold sm:px-4">
        {TABS.map(([href, label]) => {
          const current = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-12 items-center border-b-2 px-3 ${current ? "border-violet-700 text-violet-900" : "border-transparent text-slate-600 hover:text-slate-900"}`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
