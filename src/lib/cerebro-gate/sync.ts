import type { SqlClient } from "@/lib/persistence/sql-client";
import { numberStops } from "@/lib/sms-stops";
import type { DbShape } from "@/lib/types";
import { computeLookupCandidates, computePhoneHash, type PepperRing } from "./phone-hash";
import { recordStart, recordStop } from "./suppression";

/**
 * Keeps the database's copy of consents and STOPs in line with the data file, which decides. Runs
 * every five minutes and can be repeated at any time: it carries over what is already on file
 * (including opt-outs from before the database had these tables), finishes a STOP whose copy
 * failed, and re-hashes with a new pepper when one is added.
 *
 * One way only, and never looser: a number the database has as stopped and the data file does not
 * mention stays stopped. Only a START on file lifts one.
 */
export interface SyncResult {
  consents: number;
  stops: number;
  starts: number;
}

type Source = Pick<DbShape, "consents" | "borrowerLeads" | "smsOptIns" | "smsStops">;

interface ConsentRow {
  id: string;
  tenant_id: string | null;
  lead_id: string | null;
  subject: "borrower" | "loan_officer";
  channel: string;
  phone_hash: string;
  pepper_version: number;
  source: string;
  text_version: string | null;
  granted_at: string;
  revoked_at: string | null;
  revoked_source: string | null;
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

/** One row per time someone agreed to texts or calls, closed by the first "no" after it. Hashes only. */
export function consentRows(db: Source, ring: PepperRing): ConsentRow[] {
  const rows: ConsentRow[] = [];
  const add = (entries: ReadonlyArray<{ id: string; granted: boolean; source: string; order: string; at: string; textVersion?: string }>, base: Pick<ConsentRow, "tenant_id" | "lead_id" | "subject" | "channel">, phone: string | undefined) => {
    const hashed = computePhoneHash(ring, phone);
    if (!hashed) return;
    // The same order canContact() reads them in: time, and the later entry when two are equal.
    const sorted = entries.map((entry, index) => ({ ...entry, index })).sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.index - b.index));
    sorted.forEach((entry, i) => {
      if (!entry.granted) return;
      const end = sorted.slice(i + 1).find((later) => !later.granted);
      rows.push({
        ...base, id: entry.id, phone_hash: hashed.hash, pepper_version: hashed.pepperVersion, source: entry.source, text_version: entry.textVersion ?? null,
        granted_at: entry.at, revoked_at: end?.at ?? null, revoked_source: end?.source ?? null,
      });
    });
  };
  const leads = new Map(db.borrowerLeads.map((lead) => [lead.id, lead]));
  for (const [key, entries] of groupBy(db.consents.filter(({ channel }) => channel !== "email"), (entry) => `${entry.borrowerLeadId}\u0000${entry.channel}`)) {
    const lead = leads.get(key.split("\u0000")[0]);
    // An erased borrower's rows stay as they were copied: a hash and dates, nothing that names them.
    if (lead) add(entries.map((entry) => ({ ...entry, order: entry.precedenceAt ?? entry.at })), { tenant_id: lead.assignedLoId, lead_id: lead.id, subject: "borrower", channel: entries[0].channel }, lead.answers.phone);
  }
  for (const [phone, entries] of groupBy(db.smsOptIns, (entry) => entry.phone)) {
    add(entries.map((entry) => ({ ...entry, order: entry.at })), { tenant_id: null, lead_id: null, subject: "loan_officer", channel: "sms" }, phone);
  }
  return rows;
}

const BATCH = 500;

export async function syncCompliance(db: SqlClient, ring: PepperRing, source: Source): Promise<SyncResult> {
  const result: SyncResult = { consents: 0, stops: 0, starts: 0 };

  const rows = consentRows(source, ring);
  for (let start = 0; start < rows.length; start += BATCH) {
    const { rowCount } = await db.query(
      `insert into tcpa_consent_records as c
         (id, tenant_id, lead_id, subject, channel, phone_hash, pepper_version, source, text_version, granted_at, revoked_at, revoked_source)
       select r.id, r.tenant_id, r.lead_id, r.subject, r.channel, r.phone_hash, r.pepper_version, r.source, r.text_version, r.granted_at, r.revoked_at, r.revoked_source
         from jsonb_to_recordset($1::jsonb) as r (id text, tenant_id text, lead_id text, subject text, channel text, phone_hash text, pepper_version integer,
              source text, text_version text, granted_at timestamptz, revoked_at timestamptz, revoked_source text)
        where not exists (select 1 from tcpa_consent_records_archive a where a.id = r.id)
       on conflict (id) do update
         set tenant_id = excluded.tenant_id, phone_hash = excluded.phone_hash, pepper_version = excluded.pepper_version,
             revoked_at = coalesce(c.revoked_at, excluded.revoked_at), revoked_source = coalesce(c.revoked_source, excluded.revoked_source)
         where (c.tenant_id, c.phone_hash) is distinct from (excluded.tenant_id, excluded.phone_hash)
            or (c.revoked_at is null and excluded.revoked_at is not null)`,
      [JSON.stringify(rows.slice(start, start + BATCH))],
    );
    result.consents += rowCount;
  }

  const numbers = [...numberStops(source)].flatMap(([key, stop]) => {
    const candidates = computeLookupCandidates(ring, key);
    return candidates.length > 0 ? [{ key, stop, candidates }] : [];
  });
  const newest = ring.peppers[0].version;
  for (let start = 0; start < numbers.length; start += BATCH) {
    const batch = numbers.slice(start, start + BATCH);
    const { rows: active } = await db.query<{ phone_hash: string }>("select phone_hash from sms_global_suppression where active and phone_hash = any($1::text[])", [batch.flatMap(({ candidates }) => candidates)]);
    const known = new Set(active.map(({ phone_hash }) => phone_hash));
    for (const { key, stop, candidates } of batch) {
      const input = { phone: key, actor: "cerebro:sync" as const, at: new Date(stop.at) };
      // Checked under the newest pepper, so adding one re-hashes every STOP that is on file.
      if (stop.stopped && !known.has(candidates[0])) {
        const { status } = await recordStop(db, ring, { ...input, eventRef: `stop:${stop.ref}:v${newest}`, source: "sms_stop" });
        if (status === "stopped") result.stops += 1;
      }
      if (!stop.stopped && candidates.some((hash) => known.has(hash))) {
        const { status } = await recordStart(db, ring, { ...input, eventRef: `start:${stop.ref}`, source: "sms_start" });
        if (status === "lifted") result.starts += 1;
      }
    }
  }
  return result;
}
