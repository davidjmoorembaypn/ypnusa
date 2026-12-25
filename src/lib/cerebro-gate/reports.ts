import type { SqlExecutor } from "@/lib/persistence/sql-client";

/** One loan officer's week. The query itself is the database function cerebro_weekly_lo_digest. */
export interface WeeklyDigestLine {
  tenantId: string;
  sent: number;
  blocked: number;
  failed: number;
  cancelled: number;
  waiting: { p1: number; p2: number; p3: number; oldestAt: string | null };
  textConsentsAdded: number;
  textConsentsWithdrawn: number;
  /** The most common reason something did not go out. */
  topReason: string | null;
}

export async function weeklyLoDigest(db: SqlExecutor, from: Date, to: Date): Promise<WeeklyDigestLine[]> {
  if (!(from < to)) throw new Error("The week must end after it starts.");
  const { rows } = await db.query<Record<string, string | number | Date | null>>("select * from cerebro_weekly_lo_digest($1, $2)", [from.toISOString(), to.toISOString()]);
  return rows.map((row) => ({
    tenantId: String(row.tenant_id),
    sent: Number(row.sent), blocked: Number(row.blocked), failed: Number(row.failed), cancelled: Number(row.cancelled),
    waiting: {
      p1: Number(row.waiting_p1), p2: Number(row.waiting_p2), p3: Number(row.waiting_p3),
      oldestAt: row.oldest_waiting_at ? new Date(row.oldest_waiting_at).toISOString() : null,
    },
    textConsentsAdded: Number(row.text_consents_added), textConsentsWithdrawn: Number(row.text_consents_withdrawn),
    topReason: row.top_reason === null ? null : String(row.top_reason),
  }));
}

/**
 * Archives text consents withdrawn over 24 months ago and removes send records finished over 90
 * days ago (database function cerebro_run_retention). STOP records and the audit log are kept.
 */
export async function runRetention(db: SqlExecutor): Promise<{ consentsArchived: number; leasesRemoved: number }> {
  const { rows } = await db.query<{ consents_archived: number; leases_removed: number }>("select * from cerebro_run_retention()");
  return { consentsArchived: Number(rows[0].consents_archived), leasesRemoved: Number(rows[0].leases_removed) };
}
