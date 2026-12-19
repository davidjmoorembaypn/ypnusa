import type { Metadata } from "next";
import { AdminPanel, CARD, when } from "@/components/admin/panel";
import { listControlAudit } from "@/lib/admin-controls";
import { requireAdminSession } from "@/lib/auth";
import type { AdminAuditRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change log", robots: { index: false, follow: false } };

const WORDS: Record<AdminAuditRecord["action"], string> = {
  rename: "Account renamed",
  suspend: "Account suspended",
  reactivate: "Account reactivated",
  send_sign_in_link: "Sign-in link sent",
  zip_lock: "ZIP code lock",
  zip_hold: "ZIP code hold",
  zip_release: "ZIP code release",
  zip_note: "ZIP code note",
  sponsor: "Sponsor listing",
  cerebro_settings: "Cerebro settings",
  announcement: "Site banner",
  feature_flag: "Site switch",
  site_text: "Headline or Google text",
  data_export: "Data download",
};

/** Who changed what, and when. Read only: entries can't be edited or removed from the panel. */
export default async function AdminLogPage() {
  await requireAdminSession("/admin/log");
  const entries = listControlAudit(200);
  return (
    <AdminPanel title="Change log" intro="The last 200 changes made in this panel, newest first. Times are Pacific.">
      <ul className={`${CARD} divide-y divide-slate-100 text-sm`}>
        {entries.map((entry) => (
          <li key={entry.id} className="py-3">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{WORDS[entry.action] ?? entry.action}: {entry.target || entry.accountEmail}</strong>
              <time dateTime={entry.at} className="text-slate-600">{when(entry.at)}</time>
            </div>
            {entry.detail ? <p className="mt-1 break-words text-slate-700">{entry.detail}</p> : null}
            <p className="mt-1 break-all text-xs text-slate-600">by {entry.actorEmail}</p>
          </li>
        ))}
        {entries.length === 0 ? <li className="py-2 text-slate-600">No changes yet.</li> : null}
      </ul>
    </AdminPanel>
  );
}
