# BigQuery load scripts: staging to `analytics_prod`

Four GoogleSQL scripts copy rows already loaded into the staging dataset (`analytics_prod_staging`) into the reporting dataset (`analytics_prod`). They don't create tables, read Postgres or start anything on the server.

| Script | Table | How it writes |
| --- | --- | --- |
| `10_mlo_territory_events.sql` | `mlo_territory_events` | Append-only: `MERGE ... WHEN NOT MATCHED BY TARGET THEN INSERT`, keyed on `event_id` |
| `20_cerebro_jobs.sql` | `cerebro_jobs` | Upsert on `job_id`. The newest `updated_at` wins, and an older copy never overwrites a newer one |
| `30_cerebro_daily_spend.sql` | `cerebro_daily_spend` | Upsert on `(spend_date, spend_kind, scope)`. The newest `updated_at` wins |
| `40_cerebro_audit_log.sql` | `cerebro_audit_log` | Strictly insert-only: `INSERT INTO ... WHERE NOT EXISTS` on `audit_id`. No `UPDATE`, `DELETE` or `MERGE` |

## Safe to re-run

- Every script dedupes its staging rows first (`QUALIFY ROW_NUMBER() ... = 1`), so the export's 5-minute overlap window never doubles a row.
- Running the same script twice changes nothing.
- If staging is empty, the script stops (`RETURN`) before reading the target.
- Run the scripts one at a time, in numeric order. The audit log's `NOT EXISTS` check assumes no second load runs at the same moment.

## Cost safety (partition pruning)

- Every target table is partitioned and created with `require_partition_filter = TRUE`.
- Each script first reads the smallest and largest partition value in staging (`event_date`, `spend_date`, or the UTC day of `created_at`). It then limits the target scan to that range, so BigQuery reads only the partitions this load touches.
- This relies on the partition value of a row never changing. That holds for these tables: an event's date, a job's or audit entry's `created_at`, and a spend row's `spend_date`.
- Staging tables are small (one load at a time) and unpartitioned.

## No personal data or secrets

- The scripts only name the columns listed in their header. People appear only as keyed hashes made before export (`holder_hash`, `officer_hash`, `scope`).
- Emails, names, phone numbers, raw customer or officer IDs, lead IDs, message text, job payloads, error text and audit metadata are never loaded.
- `src/lib/analytics/bigquery-dml.test.ts` fails if one of those column names appears in these scripts, or if the audit-log script gains an `UPDATE`, `DELETE` or `MERGE`.
- No credentials appear in the SQL.

## Dataset location (must match)

- `analytics_prod` and `analytics_prod_staging` must be in **the same BigQuery location**, for example both `US`, or both `us-east5`. A query can't read tables from two locations, so a mismatch makes every script fail.
- Run each script with that location: `bq query --location=US ...`.
- The Cloud Storage bucket the staging loads read from must be in the same location, or in a multi-region that contains it (a `US` bucket works with a `US` dataset).
- Keep production data in a US location to match the AWS servers (us-east-2).

## Provisional columns

- The Cerebro tables don't exist in production yet. They come from PR #458 or draft PR #457, which use different column names.
- These scripts use neutral columns that the export maps either one onto. Recheck them after one of the two PRs is merged.
- The `CREATE TABLE` statements for both datasets aren't in this repo yet.

## Checking before the first run

The scripts haven't been run against BigQuery yet. Once the datasets exist, check each one without running it:

```bash
for f in ops/bigquery/dml/*.sql; do
  bq query --use_legacy_sql=false --location=US --dry_run < "$f"
done
```

Run them from the project that owns the datasets (`bq --project_id=<project> ...`), using a project ID, not a display name.
