import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh, DetailDrawer } from "@/components/admin/detail-drawer";
import { AdminPanel, BUTTON, BUTTON_LIGHT, CARD, FIELD, when } from "@/components/admin/panel";
import { FEED_KINDS, PROGRAM_FILTERS, cleanFilters, leadDetail, leadFeed, leadKpis, type LeadFilters } from "@/lib/admin-leads";
import { requireAdminSession } from "@/lib/auth";
import { readDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leads and chats", robots: { index: false, follow: false } };

const SHOWN = 100;
const KIND_STYLE = {
  lead: ["Lead", "bg-emerald-100 text-emerald-900"],
  chat: ["Chat", "bg-violet-100 text-violet-900"],
  zip: ["ZIP check", "bg-slate-200 text-slate-800"],
} as const;

function address(filters: LeadFilters, open?: string): string {
  const query = new URLSearchParams();
  if (filters.kind !== "all") query.set("show", filters.kind);
  if (filters.zip) query.set("zip", filters.zip);
  if (filters.program) query.set("program", filters.program);
  if (open) query.set("open", open);
  const text = query.toString();
  return text ? `/admin/leads?${text}` : "/admin/leads";
}

function Facts({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="mt-2 space-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3">
          <dt className="font-semibold text-slate-600">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function AdminLeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminSession("/admin/leads");
  const params = await searchParams;
  const filters = cleanFilters(params);
  const db = readDb();
  const kpis = leadKpis(db);
  const feed = leadFeed(db, filters);
  const open = typeof params.open === "string" ? /^(lead|chat)\.(.+)$/.exec(params.open) : null;
  const detail = open ? leadDetail(db, open[1], open[2]) : null;
  const n = (value: number) => value.toLocaleString("en-US");

  const stats: Array<[string, string, string]> = [
    ["ZIP checks today", n(kpis.checks.today), `${n(kpis.checks.week)} in 7 days · ${n(kpis.checks.month)} in 30 days`],
    ["Borrower inquiries", n(kpis.leads.total), `${n(kpis.leads.week)} in the last 7 days`],
    ["Average readiness", kpis.averageReadiness === null ? "No leads yet" : `${kpis.averageReadiness}/100`, "Points from fixed rules, all leads"],
  ];

  return (
    <AdminPanel title="Leads and Cerebro chats" intro="Real people's details. Keep them private. This page refreshes itself every 30 seconds.">
      <AutoRefresh />
      <dl className="grid gap-4 sm:grid-cols-3">
        {stats.map(([label, value, note]) => (
          <div key={label} className={CARD}>
            <dt className="text-sm font-semibold text-slate-600">{label}</dt>
            <dd className="mt-1 text-2xl font-bold">{value}</dd>
            <dd className="mt-1 text-xs text-slate-600">{note}</dd>
          </div>
        ))}
      </dl>
      <section className={CARD}>
        <h2 className="font-semibold">Most checked ZIP codes, last 30 days</h2>
        {kpis.topZips.length ? (
          <ol className="mt-2 flex flex-wrap gap-2 text-sm">
            {kpis.topZips.map((item) => (
              <li key={item.zip}>
                <Link href={address({ kind: "zip", zip: item.zip, program: "" })} className={BUTTON_LIGHT}>
                  {item.zip}{item.place ? ` ${item.place}` : ""}: {item.count}
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-slate-600">No checks counted yet. Only the number of checks is kept, never who checked.</p>
        )}
      </section>

      <section className={CARD}>
        <form method="get" action="/admin/leads" className="grid items-end gap-4 sm:grid-cols-4">
          <label className="text-sm font-semibold">
            Show
            <select name="show" defaultValue={filters.kind} className={FIELD}>
              {Object.entries(FEED_KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">
            ZIP code
            <input name="zip" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} defaultValue={filters.zip} className={FIELD} />
          </label>
          <label className="text-sm font-semibold">
            Loan program
            <select name="program" defaultValue={filters.program} className={FIELD}>
              <option value="">Any</option>
              {PROGRAM_FILTERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" className={BUTTON}>Filter</button>
            <Link href="/admin/leads" className={BUTTON_LIGHT}>Clear</Link>
          </div>
        </form>
        {filters.program === "HEIR" ? (
          <p className="mt-3 text-xs text-slate-600">Shows people who mentioned probate or an inherited home in a chat. Forms never record it.</p>
        ) : null}
        <form method="get" action="/api/admin/leads/export" className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          <button name="type" value="leads" className={BUTTON_LIGHT}>Download leads (CSV)</button>
          <button name="type" value="zips" className={BUTTON_LIGHT}>Download ZIP checks (CSV)</button>
        </form>
        <p className="mt-2 text-xs text-slate-600">
          Downloads include everything, not only what is filtered, and are noted in the change log. Only contact people who agreed to that kind of contact.
        </p>
      </section>

      <section aria-label="Activity" className="rounded-xl border border-slate-200 bg-white">
        <p className="border-b border-slate-200 px-5 py-3 text-sm text-slate-600">
          {feed.length > SHOWN ? `Newest ${SHOWN} of ${n(feed.length)}` : `${feed.length} ${feed.length === 1 ? "item" : "items"}`}
        </p>
        <ul className="divide-y divide-slate-200">
          {feed.slice(0, SHOWN).map((item) => {
            const [label, style] = KIND_STYLE[item.kind];
            const row = (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${style}`}>{label}</span>
                <span className="font-semibold">{item.title}</span>
                <span className="text-slate-600">{[item.kind === "zip" ? "" : item.zip, item.place, item.program, item.note].filter(Boolean).join(" · ")}</span>
                {item.readiness === null ? null : <span className="font-semibold">{item.readiness}/100</span>}
                <span className="ml-auto text-xs text-slate-600">{item.kind === "zip" ? item.id.slice(0, 10) : when(item.at)}</span>
              </span>
            );
            return (
              <li key={`${item.kind}-${item.id}`}>
                {item.kind === "zip" ? row : (
                  <Link href={address(filters, `${item.kind}.${item.id}`)} scroll={false} prefetch={false} className="block hover:bg-slate-50">{row}</Link>
                )}
              </li>
            );
          })}
        </ul>
        {feed.length ? null : <p className="px-5 py-6 text-sm text-slate-600">Nothing matches.</p>}
      </section>

      {detail && open ? (
        <DetailDrawer key={open[0]} closeHref={address(filters)} label={`Details for ${detail.title}`}>
          <h2 className="text-xl font-semibold">{detail.title}</h2>
          <p className="text-sm text-slate-600">{when(detail.at)}</p>
          <h3 className="mt-5 font-semibold">Handoff summary</h3>
          <Facts rows={detail.summary} />
          <h3 className="mt-5 font-semibold">Contact</h3>
          <Facts rows={detail.contact} />
          <h3 className="mt-5 font-semibold">Agreed to be contacted by</h3>
          <Facts rows={detail.consent} />
          <h3 className="mt-5 font-semibold">Assigned loan officer</h3>
          <p className="mt-1 text-sm">{detail.assigned}</p>
          <h3 className="mt-5 font-semibold">Conversation</h3>
          {detail.messages.length ? (
            <ol className="mt-2 space-y-3 text-sm">
              {detail.messages.map((message) => (
                <li key={message.id} className={`rounded-xl p-3 ${message.role === "user" ? "ml-6 bg-violet-50" : "mr-6 bg-slate-100"}`}>
                  <p className="text-xs font-semibold text-slate-600">
                    {message.role === "user" ? "Visitor" : message.author === "officer" ? (message.authorName ?? "Loan officer") : "Cerebro"} · {when(message.createdAt)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words">{message.content}</p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-slate-600">No chat. This person used the form.</p>
          )}
        </DetailDrawer>
      ) : null}
    </AdminPanel>
  );
}
