# Retiring a column from a BigQuery `analytics_prod` table

This is how to drop a column (`ALTER TABLE ... DROP COLUMN`) from a reporting table without breaking a load, a view or a dashboard, and without touching the append-only audit log.

It changes BigQuery only. It never touches RDS, the #457/#458 migrations or the server.

## Steps

1. **Run the local check.**

   ```bash
   npx tsx scripts/bigquery-column-drop-check.ts --table <table> --column <column> --location US
   ```

   It exits with code 2 and says why when the drop is blocked:
   - The column is the table's partitioning, clustering or key column. BigQuery can't drop those, and the load scripts dedupe on the key.
   - The table is `cerebro_audit_log` and no policy is named (see "The audit log" below).
   - A load script or export code in this repo still names the column. It lists each `file:line`.

   When nothing blocks, it prints four read-only BigQuery checks and the `DROP` statement.

2. **Remove the column from this repo first.** Take it out of the export mapping, the staging load and every `ops/bigquery/dml/*.sql` script that lists it. Merge that change, then let at least one scheduled load run. The `MERGE` and `INSERT` scripts name every column, so dropping a column they still name breaks the next load.

3. **Run the BigQuery checks**, first with `--dry_run`, then for real:
   1. The column exists and isn't a partitioning or clustering column (exactly one row).
   2. No view or materialized view in that location names it (no rows).
   3. No stored procedure or function names it (no rows).
   4. Nothing queried it from that table in the last 30 days (no rows). This includes Looker Studio dashboards, scheduled queries and people. Check 4 needs `bigquery.jobs.listAll`.

   Then look at any dashboard that doesn't query BigQuery directly, such as an extract or a cached copy.

4. **Drop it**, with the statement the check printed, which always uses `IF EXISTS`:

   ```sql
   ALTER TABLE `analytics_prod.<table>` DROP COLUMN IF EXISTS <column>;
   ```

   Run it as the project that owns the dataset: `bq --project_id=<project-id> query --use_legacy_sql=false --location=US`. Use a project **ID**: lowercase letters, digits and hyphens. A name like `ypn_usa` with an underscore is not a valid project ID.

5. **If something breaks**, the column can be restored with time travel for as long as the dataset's time-travel window lasts (7 days by default). Restore it by copying the table as of a moment before the drop.

## The audit log

- `cerebro_audit_log` is append-only, here and in Postgres. Its columns are not dropped.
- The only exception is a written retention or legal policy that requires it. Pass that policy's ticket ID or https link with `--policy-ref`, and keep it with the change.
- Don't use the `CREATE OR REPLACE TABLE ... AS SELECT * EXCEPT` storage trick below on the audit log either. It rewrites every row.

## Storage is freed later, not at the drop

- Dropping a column only changes the table's definition. BigQuery frees the column's storage the next time the table is written, by a load or a background job. There is no guaranteed timing.
- To free it at once, overwrite the table without the column (`CREATE OR REPLACE TABLE ... AS SELECT * EXCEPT (column) ...`). Restate the table's `PARTITION BY`, `CLUSTER BY` and `OPTIONS` (including `require_partition_filter`), or the new table loses them.
- Even after the overwrite, the old data stays in time-travel storage (up to 7 days by default) and then fail-safe storage (7 more days, which can't be changed).

## Logical vs physical storage billing

The billing model is set per dataset (`storage_billing_model`).

| Model | What you pay for | Effect of a drop |
| --- | --- | --- |
| **Logical** (uncompressed bytes, the default) | Active and long-term storage | The bill falls once the storage is freed. Time-travel and fail-safe copies are included at no extra cost. |
| **Physical** (compressed bytes) | Active and long-term storage, plus time-travel and fail-safe storage, all at the active rate | An overwrite to reclaim space can raise the bill for up to about 14 days, because the old bytes are billed as time-travel and then fail-safe storage. A shorter time-travel window lowers this but shortens the restore window in step 5. |

For tables this small, the logical model (the default) is the simpler choice.
