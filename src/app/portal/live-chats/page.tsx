import Link from "next/link";
import type { Metadata } from "next";
import { SessionBar } from "@/components/session-bar";
import { LiveChatsConsole } from "@/components/portal/live-chats-console";
import { requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live chats",
  robots: { index: false, follow: false },
};

export default async function LiveChatsPage() {
  await requireSession("/portal/live-chats");
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-700">Live chats</p>
            <h1 className="text-3xl font-semibold tracking-tight">Borrower chats on your page</h1>
            <p className="max-w-2xl text-sm leading-6 text-slate-600">
              Cerebro answers borrowers who chat on your page. Take over any chat to pause Cerebro and reply
              yourself, then hand it back when you&apos;re done.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="w-fit rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              Dashboard
            </Link>
            <SessionBar />
          </div>
        </header>
        <LiveChatsConsole />
      </div>
    </main>
  );
}
