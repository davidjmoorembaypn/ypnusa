/**
 * Pre-flight for dropping a column from an `analytics_prod` table in BigQuery
 * (ALTER TABLE ... DROP COLUMN). It never connects to BigQuery: it checks this repo, applies the
 * guards below, and writes the read-only BigQuery queries and the DROP statement for a person to run.
 * Runbook: docs/BIGQUERY_COLUMN_DEPRECATION.md. CLI: scripts/bigquery-column-drop-check.ts.
 *
 * Guards (any one blocks the drop):
 *  - BigQuery refuses to drop partitioning, clustering and key columns; stop before trying.
 *  - cerebro_audit_log is append-only: no column is dropped from it unless a written retention or
 *    legal policy requires it, named with policyRef (a ticket id or https link).
 *  - Any load script or code in this repo that still names the column (the MERGE/INSERT scripts list
 *    every column, so a drop would break the next load).
 */
import fs from "node:fs";
import path from "node:path";

export const DATASET = "analytics_prod";

export interface TableSpec {
  /** Columns the load scripts write, from the headers of ops/bigquery/dml/*.sql. */
  columns: readonly string[];
  partitionColumn: string;
  clusterColumns: readonly string[];
  keyColumns: readonly string[];
  appendOnly: boolean;
}

export const TABLE_SPECS: Readonly<Record<string, TableSpec>> = {
  mlo_territory_events: {
    columns: ["event_id", "event_type", "event_timestamp", "event_date", "zip", "source", "release_reason", "holder_hash", "amount_cents", "exported_at"],
    partitionColumn: "event_date",
    clusterColumns: ["zip", "event_type"],
    keyColumns: ["event_id"],
    appendOnly: false,
  },
  cerebro_jobs: {
    columns: ["job_id", "job_type", "status", "officer_hash", "zip", "attempts", "max_attempts", "run_after", "locked_at", "token_budget", "tokens_used", "cost_micro_usd", "has_error", "created_at", "updated_at", "completed_at", "exported_at"],
    partitionColumn: "created_at",
    clusterColumns: ["status", "job_type"],
    keyColumns: ["job_id"],
    appendOnly: false,
  },
  cerebro_daily_spend: {
    columns: ["spend_date", "spend_kind", "scope", "cap_micro_usd", "spent_micro_usd", "unit_count", "updated_at", "exported_at"],
    partitionColumn: "spend_date",
    clusterColumns: ["spend_kind"],
    keyColumns: ["spend_date", "spend_kind", "scope"],
    appendOnly: false,
  },
  cerebro_audit_log: {
    columns: ["audit_id", "created_at", "actor_type", "action", "decision", "channel", "job_id", "officer_hash", "cost_micro_usd", "exported_at"],
    partitionColumn: "created_at",
    clusterColumns: ["action"],
    keyColumns: ["audit_id"],
    appendOnly: true,
  },
};

/** Where load scripts and export code live; every file here is searched for the column name. */
const SCAN_DIRS = ["ops/bigquery", "src/lib/analytics", "scripts"];
const SCAN_EXT = new Set([".sql", ".ts", ".mjs", ".js", ".sh"]);
/** This module, its CLI and its test name every column on purpose. */
const SELF = new Set(["src/lib/analytics/bigquery-column-drop.ts", "src/lib/analytics/bigquery-column-drop.test.ts", "scripts/bigquery-column-drop-check.ts"]);

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,299}$/;
const LOCATION = /^[A-Za-z0-9-]{2,40}$/;
const POLICY_REF = /^([A-Z][A-Z0-9]+-\d+|https:\/\/\S+)$/;

export interface RepoReference {
  file: string;
  line: number;
  text: string;
}

export interface ColumnDropPlan {
  table: string;
  column: string;
  /** Reasons the drop must not go ahead. Empty when allowed. */
  blocked: string[];
  /** Files in this repo that still name the column; update them before dropping. */
  references: RepoReference[];
  /** Notes that do not block (for example, a column this repo does not know). */
  warnings: string[];
  /** Read-only BigQuery queries to run first; each must return no rows (the first, exactly one). */
  verificationSql: string;
  /** The statement to run once everything above is clear. */
  dropSql: string;
}

export interface PlanInput {
  table: string;
  column: string;
  /** BigQuery location of the dataset, e.g. "US" or "us-east5". */
  location?: string;
  /** Ticket id (ABC-123) or https link to the policy that requires changing the audit log. */
  policyRef?: string;
  repoRoot?: string;
}

function listFiles(root: string, dir: string): string[] {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : listFiles(root, rel);
    return SCAN_EXT.has(path.extname(entry.name)) ? [rel] : [];
  });
}

export function findRepoReferences(column: string, repoRoot = process.cwd()): RepoReference[] {
  const word = new RegExp(`\\b${column}\\b`, "i");
  return SCAN_DIRS.flatMap((dir) => listFiles(repoRoot, dir))
    .filter((file) => !SELF.has(file))
    .flatMap((file) =>
      fs
        .readFileSync(path.join(repoRoot, file), "utf8")
        .split(/\r?\n/)
        .flatMap((text, i) => (word.test(text) ? [{ file, line: i + 1, text: text.trim().slice(0, 160) }] : [])),
    );
}

/** BigQuery's region qualifier for INFORMATION_SCHEMA: "US" -> "region-us". */
export const regionQualifier = (location: string) => `region-${location.toLowerCase()}`;

export function verificationSql(table: string, column: string, location: string): string {
  const region = regionQualifier(location);
  // Whole-word, case-insensitive match on the column name inside stored SQL.
  const pattern = `r'(?i)\\b${column}\\b'`;
  return `-- Read-only checks before: ALTER TABLE \`${DATASET}.${table}\` DROP COLUMN ${column}
-- Run each with: bq query --use_legacy_sql=false --location=${location} --dry_run first, then without --dry_run.

-- 1. The column exists and is not a partitioning or clustering column. Expect exactly one row,
--    with is_partitioning_column = 'NO' and clustering_ordinal_position NULL.
SELECT column_name, data_type, is_partitioning_column, clustering_ordinal_position
FROM \`${DATASET}.INFORMATION_SCHEMA.COLUMNS\`
WHERE table_name = '${table}' AND column_name = '${column}';

-- 2. No view or materialized view in this location names the column. Expect no rows.
SELECT table_schema, table_name, table_type
FROM \`${region}.INFORMATION_SCHEMA.TABLES\`
WHERE table_type IN ('VIEW', 'MATERIALIZED VIEW')
  AND REGEXP_CONTAINS(ddl, ${pattern});

-- 3. No stored procedure or function names the column. Expect no rows.
SELECT routine_schema, routine_name
FROM \`${region}.INFORMATION_SCHEMA.ROUTINES\`
WHERE REGEXP_CONTAINS(routine_definition, ${pattern});

-- 4. No dashboard, scheduled query or person read the column from this table in the last 30 days.
--    Expect no rows. Needs bigquery.jobs.listAll on the project. Looker Studio and scheduled
--    queries show up here as the account that runs them.
SELECT user_email, job_type, statement_type, COUNT(*) AS jobs, MAX(creation_time) AS last_seen
FROM \`${region}.INFORMATION_SCHEMA.JOBS_BY_PROJECT\`
WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
  AND state = 'DONE'
  AND EXISTS (
    SELECT 1 FROM UNNEST(referenced_tables) AS t
    WHERE t.dataset_id = '${DATASET}' AND t.table_id = '${table}'
  )
  AND REGEXP_CONTAINS(query, ${pattern})
GROUP BY user_email, job_type, statement_type
ORDER BY last_seen DESC;
`;
}

export function planColumnDrop(input: PlanInput): ColumnDropPlan {
  const { table, column } = input;
  const location = input.location ?? "US";
  const blocked: string[] = [];
  const warnings: string[] = [];

  if (!IDENTIFIER.test(column)) blocked.push(`"${column}" is not a valid BigQuery column name.`);
  if (!LOCATION.test(location)) blocked.push(`"${location}" is not a BigQuery location.`);
  const spec = TABLE_SPECS[table];
  if (!spec) blocked.push(`"${table}" is not an ${DATASET} table this repo manages (${Object.keys(TABLE_SPECS).join(", ")}).`);

  if (spec) {
    if (column === spec.partitionColumn) blocked.push(`${column} is the partitioning column of ${table}; BigQuery cannot drop it.`);
    if (spec.clusterColumns.includes(column)) blocked.push(`${column} is a clustering column of ${table}; BigQuery cannot drop it.`);
    if (spec.keyColumns.includes(column)) blocked.push(`${column} is part of ${table}'s key; the load scripts deduplicate on it.`);
    if (spec.appendOnly && !(input.policyRef && POLICY_REF.test(input.policyRef))) {
      blocked.push(
        `${table} is append-only: columns are not dropped from it unless a written retention or legal policy requires it. Pass that policy's ticket id or https link (--policy-ref).`,
      );
    }
    if (!spec.columns.includes(column)) {
      warnings.push(`${table} has no ${column} column in this repo's load scripts. If it exists in BigQuery, check 1 below confirms it; IF EXISTS makes the drop a no-op if it does not.`);
    }
  }

  const valid = IDENTIFIER.test(column) && LOCATION.test(location) && Boolean(spec);
  const references = IDENTIFIER.test(column) ? findRepoReferences(column, input.repoRoot) : [];
  if (references.length > 0) blocked.push(`${references.length} line(s) in this repo still name ${column}; update or remove them first (see references).`);

  return {
    table,
    column,
    blocked,
    references,
    warnings,
    verificationSql: valid ? verificationSql(table, column, location) : "",
    dropSql: valid ? `ALTER TABLE \`${DATASET}.${table}\` DROP COLUMN IF EXISTS ${column};` : "",
  };
}
