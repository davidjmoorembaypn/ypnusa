/**
 * Pre-flight before dropping a column from an analytics_prod BigQuery table. Prints guards, repo
 * references, the read-only BigQuery checks and the DROP statement. Never connects to BigQuery.
 *
 *   npx tsx scripts/bigquery-column-drop-check.ts --table mlo_territory_events --column legacy_debug_note [--location US] [--policy-ref ABC-123]
 *
 * Exit code: 0 = clear to run the BigQuery checks, then the drop; 2 = blocked.
 * Runbook: docs/BIGQUERY_COLUMN_DEPRECATION.md
 */
import { planColumnDrop } from "@/lib/analytics/bigquery-column-drop";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const table = arg("table");
const column = arg("column");
if (!table || !column) {
  console.error("Usage: --table <name> --column <name> [--location US] [--policy-ref ABC-123|https://...]");
  process.exit(2);
}

const plan = planColumnDrop({ table, column, location: arg("location"), policyRef: arg("policy-ref") });
for (const w of plan.warnings) console.log(`NOTE: ${w}`);
for (const r of plan.references) console.log(`REFERENCE: ${r.file}:${r.line}  ${r.text}`);
if (plan.blocked.length > 0) {
  for (const b of plan.blocked) console.log(`BLOCKED: ${b}`);
  process.exit(2);
}
console.log("\nNo guard blocks this drop. Run these read-only checks in BigQuery:\n");
console.log(plan.verificationSql);
console.log("When every check is clear, run:\n");
console.log(plan.dropSql);
