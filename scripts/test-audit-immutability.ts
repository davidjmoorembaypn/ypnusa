import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SqlClient } from "../src/lib/persistence/sql-client";
import { openTestDatabase } from "./cerebro-test-db";

/**
 * npm run cerebro:smoke. Runs db/tests/cerebro_audit_immutability_smoke.sql, then tries the same
 * two forbidden changes the way the app would (through its own database driver), plus the two
 * other promises the database makes: a sent message stays sent, and the STOP list is never deleted.
 */
const SMOKE_SQL = fileURLToPath(new URL("../db/tests/cerebro_audit_immutability_smoke.sql", import.meta.url));
const HASH = `v1:${"a".repeat(64)}`;

class RollBack extends Error {}

async function refused(db: SqlClient, label: string, setup: string, attempt: string): Promise<void> {
  await db
    .transaction(async (tx) => {
      await tx.exec(setup);
      await tx.exec("savepoint attempt");
      let code: string | undefined = "no refusal: it went through";
      try {
        await tx.exec(attempt);
      } catch (error) {
        code = (error as { code?: string }).code;
      }
      // 23001 is restrict_violation: refused by our own lock, not by a typo in this script.
      if (code !== "23001") throw new Error(`${label}: expected the database to refuse with 23001, got ${code}`);
      await tx.exec("rollback to savepoint attempt");
      throw new RollBack();
    })
    .catch((error) => {
      if (!(error instanceof RollBack)) throw error;
    });
  console.log(`ok - ${label} refused`);
}

async function main() {
  const db = await openTestDatabase();
  try {
    await db.exec(readFileSync(SMOKE_SQL, "utf8"));
    console.log("ok - cerebro_audit_immutability_smoke.sql passed");
    const line = "insert into cerebro_audit_log (event, actor, event_ref) values ('smoke', 'cerebro:gate', 'smoke-ts')";
    await refused(db, "audit log UPDATE", line, "update cerebro_audit_log set actor = 'cerebro:worker' where event_ref = 'smoke-ts'");
    await refused(db, "audit log DELETE", line, "delete from cerebro_audit_log where event_ref = 'smoke-ts'");
    await refused(db, "audit log TRUNCATE", line, "truncate cerebro_audit_log");
    const sent = `insert into cerebro_dispatch_leases (event_id, tenant_id, channel, phone_hash, payload_hash, policy_version, status, finished_at)
                  values ('smoke-ts', 'lo_smoke', 'sms', '${HASH}', '${"b".repeat(64)}', 'smoke', 'SENT', now())`;
    await refused(db, "sent message UPDATE", sent, "update cerebro_dispatch_leases set status = 'PENDING', finished_at = null where event_id = 'smoke-ts'");
    const stop = `insert into sms_global_suppression (phone_hash, pepper_version, source) values ('${HASH}', 1, 'smoke') on conflict do nothing`;
    await refused(db, "STOP list DELETE", stop, "delete from sms_global_suppression");
    const { rows } = await db.query<{ left: string }>(
      "select count(*) as left from cerebro_audit_log where event_ref in ('smoke-test', 'smoke-ts')",
    );
    if (Number(rows[0].left) !== 0) throw new Error("The smoke test left audit lines behind.");
    console.log("ok - nothing left behind");
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error("cerebro-smoke FAILED:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
