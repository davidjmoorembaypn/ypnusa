import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TABLE_SPECS, planColumnDrop, regionQualifier } from "@/lib/analytics/bigquery-column-drop";

test("an unknown column with no references is allowed, with a note and IF EXISTS", () => {
  const plan = planColumnDrop({ table: "mlo_territory_events", column: "legacy_debug_note" });
  assert.deepEqual(plan.blocked, []);
  assert.equal(plan.references.length, 0);
  assert.match(plan.warnings.join(" "), /no legacy_debug_note column/);
  assert.equal(plan.dropSql, "ALTER TABLE `analytics_prod.mlo_territory_events` DROP COLUMN IF EXISTS legacy_debug_note;");
  assert.match(plan.verificationSql, /region-us\.INFORMATION_SCHEMA\.TABLES/);
  assert.match(plan.verificationSql, /INFORMATION_SCHEMA\.ROUTINES/);
  assert.match(plan.verificationSql, /INFORMATION_SCHEMA\.JOBS_BY_PROJECT/);
  assert.match(plan.verificationSql, /is_partitioning_column/);
});

test("the append-only audit log is blocked unless a policy is named", () => {
  const blocked = planColumnDrop({ table: "cerebro_audit_log", column: "legacy_debug_note" });
  assert.ok(blocked.blocked.some((b) => /append-only/.test(b)));
  assert.equal(planColumnDrop({ table: "cerebro_audit_log", column: "legacy_debug_note", policyRef: "because" }).blocked.length, 1);
  assert.deepEqual(planColumnDrop({ table: "cerebro_audit_log", column: "legacy_debug_note", policyRef: "LEGAL-42" }).blocked, []);
  assert.deepEqual(planColumnDrop({ table: "cerebro_audit_log", column: "legacy_debug_note", policyRef: "https://example.com/retention" }).blocked, []);
});

test("partitioning, clustering and key columns are blocked", () => {
  for (const [table, spec] of Object.entries(TABLE_SPECS)) {
    for (const column of new Set([spec.partitionColumn, ...spec.clusterColumns, ...spec.keyColumns])) {
      const plan = planColumnDrop({ table, column, policyRef: "LEGAL-1" });
      assert.ok(plan.blocked.length > 0, `${table}.${column}`);
    }
  }
});

test("a column the load scripts still name is blocked, with file and line", () => {
  const plan = planColumnDrop({ table: "cerebro_jobs", column: "has_error" });
  assert.ok(plan.references.some((r) => r.file === "ops/bigquery/dml/20_cerebro_jobs.sql"));
  assert.ok(plan.blocked.some((b) => /still name has_error/.test(b)));
});

test("references are found in any scanned file, and this module is skipped", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bq-drop-"));
  fs.mkdirSync(path.join(root, "ops", "bigquery", "views"), { recursive: true });
  fs.writeFileSync(path.join(root, "ops", "bigquery", "views", "v.sql"), "SELECT\n  legacy_debug_note\nFROM t");
  const plan = planColumnDrop({ table: "mlo_territory_events", column: "legacy_debug_note", repoRoot: root });
  assert.deepEqual(plan.references, [{ file: "ops/bigquery/views/v.sql", line: 2, text: "legacy_debug_note" }]);
  fs.rmSync(root, { recursive: true, force: true });
});

test("bad names, tables and locations produce no SQL", () => {
  for (const input of [
    { table: "mlo_territory_events", column: "x; DROP TABLE y" },
    { table: "users", column: "email" },
    { table: "mlo_territory_events", column: "note", location: "us'; --" },
  ]) {
    const plan = planColumnDrop(input);
    assert.ok(plan.blocked.length > 0, JSON.stringify(input));
    assert.equal(plan.dropSql, "");
    assert.equal(plan.verificationSql, "");
  }
  assert.equal(regionQualifier("us-east5"), "region-us-east5");
});
