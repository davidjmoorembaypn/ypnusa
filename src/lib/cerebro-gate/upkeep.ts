import { decideDispatch, officerFor } from "@/lib/cerebro-dispatch";
import { readDb, reopenKeptAction } from "@/lib/db";
import type { SqlClient } from "@/lib/persistence/sql-client";
import type { DbShape } from "@/lib/types";
import { evaluateHardenedGate, type GateDecision } from "./gate";
import type { LeaseKey } from "./leases";
import { gateDatabase, gateInputFor, KEPT_PREFIX, logGateProblem, notePass, resolveGateSettings, type GateSettings } from "./live";
import { replayQuarantinedBatch } from "./replay";
import { runRetention } from "./reports";
import { syncCompliance } from "./sync";

/**
 * The gate's background work, every five minutes inside the server process and only when
 * CEREBRO_GATE_MODE is shadow or enforce: copy consents and STOPs to the database, look again at
 * messages held under older rules (enforce only), and once a day run the clean-up when
 * CEREBRO_RETENTION is on. Safe with several servers: every step locks what it changes.
 */
const EVERY_MS = 5 * 60_000;
const RETENTION_EVERY_MS = 24 * 60 * 60_000;

/** A kept Cerebro text as it would go out today, judged by today's rules. Null when there is nothing left to send. */
export async function judgeAgain(key: LeaseKey, settings: GateSettings, now: Date, db: DbShape = readDb()): Promise<GateDecision | null> {
  const action = db.cerebroActions.find(({ id, loId }) => id === key.eventId && loId === key.tenantId);
  if (!action || action.status === "dismissed" || action.status === "sent") return null;
  // The officer is on it: approved and about to go through the whole gate by itself.
  if (action.status !== "awaiting_approval" || !action.holdReason?.startsWith(KEPT_PREFIX)) throw new Error("not decidable now");
  const officer = officerFor(action.loId);
  const lead = db.borrowerLeads.find(({ id }) => id === action.borrowerLeadId);
  const again = decideDispatch({ ...action, status: "held", holdReason: undefined }, lead, officer, db, now);
  // Not something Cerebro would send now, for a reason of the app's own checks: undecided, so it stays kept.
  if (again.action !== "send" || again.channel !== "text" || !lead) throw new Error("not decidable now");
  const text = { eventId: action.id, officer, lead, to: again.to, body: again.body, ...(again.sentWithoutReview ? {} : { approvedAt: action.approvedAt ?? action.updatedAt }) };
  // Both STOP lists are checked again when it is really sent: this only decides whether to try.
  return evaluateHardenedGate(gateInputFor(text, settings, async () => false, now), { now });
}

export async function runUpkeep(db: SqlClient, settings: GateSettings, options: { now?: Date; retention?: boolean } = {}) {
  if (!settings.ring) throw new Error("no pepper");
  const now = options.now ?? new Date();
  const synced = await syncCompliance(db, settings.ring, readDb());
  let released = 0;
  if (settings.mode === "enforce") {
    const replayed = await replayQuarantinedBatch(db, { evaluate: (key) => judgeAgain(key, settings, now) });
    for (const { eventId } of replayed.released) if (reopenKeptAction(eventId, KEPT_PREFIX, now)) released += 1;
  }
  const cleaned = options.retention ? await runRetention(db) : null;
  return { synced, released, cleaned };
}

let timer: ReturnType<typeof setInterval> | null = null;
let busy = false;
let lastRetention = 0;

export function startGateUpkeep(): void {
  if (timer) return;
  const first = resolveGateSettings();
  // Said once at start: a wrong setting must not be silent, least of all when texts wait for it.
  for (const problem of first.problems) console.error(`[cerebro-gate] ${problem}`);
  if (first.mode === "off") return;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const settings = resolveGateSettings();
      if (settings.mode === "off" || settings.problems.length > 0) return;
      const retention = settings.retention && Date.now() - lastRetention >= RETENTION_EVERY_MS;
      const { synced, released, cleaned } = await runUpkeep(await gateDatabase(), settings, { retention });
      if (retention) lastRetention = Date.now();
      notePass(true);
      if (synced.stops || synced.starts || released) console.log(`[cerebro-gate] copied ${synced.stops} STOP(s) and ${synced.starts} START(s); released ${released} text(s) under the new rules`);
      if (cleaned) console.log(`[cerebro-gate] clean-up: ${cleaned.consentsArchived} old consent(s) archived, ${cleaned.leasesRemoved} old send record(s) removed`);
    } catch (error) {
      notePass(false);
      logGateProblem("a pass did not finish", error);
    } finally {
      busy = false;
    }
  };
  // A little after start, so the tables have been created (src/lib/persistence/schema.ts).
  setTimeout(() => void tick(), 20_000).unref?.();
  timer = setInterval(() => void tick(), EVERY_MS);
  timer.unref?.();
}
