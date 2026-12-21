-- cerebro_jobs: staging -> analytics_prod (mutable rows, idempotent upsert).
--
-- A job changes status over its life, so each load keeps the newest version of every job:
-- deduplicated on job_id, newest updated_at wins, and an older or equal copy never overwrites a
-- newer one. Re-running a load changes nothing.
--
-- PROVISIONAL: the Postgres table comes from #458 or draft #457, which use different columns.
-- The export maps either one onto the columns below; revisit once one of them is merged.
--
-- Assumed tables (DDL not in this repo yet; see README.md):
--   analytics_prod_staging.cerebro_jobs  overwritten by each load, not partitioned
--   analytics_prod.cerebro_jobs          PARTITION BY DATE(created_at), CLUSTER BY status, job_type,
--                                        require_partition_filter = TRUE
-- Columns: job_id STRING (key), job_type STRING, status STRING, officer_hash STRING, zip STRING,
--   attempts INT64, max_attempts INT64, run_after TIMESTAMP, locked_at TIMESTAMP,
--   token_budget INT64, tokens_used INT64, cost_micro_usd INT64, has_error BOOL,
--   created_at TIMESTAMP, updated_at TIMESTAMP, completed_at TIMESTAMP, exported_at TIMESTAMP.
-- No PII or secrets: the job payload, idempotency key, error text and worker name are never
-- exported; officer_hash is a keyed hash made before export.
--
-- Run as one script: bq query --use_legacy_sql=false --location=<dataset location> < this file

DECLARE range_start TIMESTAMP;
DECLARE range_end TIMESTAMP;

-- Whole UTC days covering every staged job's created_at (the partition column).
SET (range_start, range_end) = (
  SELECT AS STRUCT
    TIMESTAMP_TRUNC(MIN(created_at), DAY),
    TIMESTAMP_ADD(TIMESTAMP_TRUNC(MAX(created_at), DAY), INTERVAL 1 DAY)
  FROM `analytics_prod_staging.cerebro_jobs`
);

IF range_start IS NULL THEN
  RETURN;
END IF;

MERGE `analytics_prod.cerebro_jobs` AS T
USING (
  SELECT
    job_id, job_type, status, officer_hash, zip, attempts, max_attempts, run_after, locked_at,
    token_budget, tokens_used, cost_micro_usd, has_error, created_at, updated_at, completed_at,
    exported_at
  FROM `analytics_prod_staging.cerebro_jobs`
  WHERE job_id IS NOT NULL
    AND created_at IS NOT NULL
    AND updated_at IS NOT NULL
  -- One row per job: the newest version in this load.
  QUALIFY ROW_NUMBER() OVER (PARTITION BY job_id ORDER BY updated_at DESC, exported_at DESC) = 1
) AS S
-- created_at never changes, so an existing job is always inside the staged day range. The range
-- prunes the target to those partitions and satisfies require_partition_filter.
ON T.job_id = S.job_id
  AND T.created_at >= range_start
  AND T.created_at < range_end
WHEN MATCHED AND S.updated_at > T.updated_at THEN
  UPDATE SET
    job_type = S.job_type,
    status = S.status,
    officer_hash = S.officer_hash,
    zip = S.zip,
    attempts = S.attempts,
    max_attempts = S.max_attempts,
    run_after = S.run_after,
    locked_at = S.locked_at,
    token_budget = S.token_budget,
    tokens_used = S.tokens_used,
    cost_micro_usd = S.cost_micro_usd,
    has_error = S.has_error,
    updated_at = S.updated_at,
    completed_at = S.completed_at,
    exported_at = S.exported_at
WHEN NOT MATCHED BY TARGET THEN
  INSERT (
    job_id, job_type, status, officer_hash, zip, attempts, max_attempts, run_after, locked_at,
    token_budget, tokens_used, cost_micro_usd, has_error, created_at, updated_at, completed_at,
    exported_at
  )
  VALUES (
    S.job_id, S.job_type, S.status, S.officer_hash, S.zip, S.attempts, S.max_attempts,
    S.run_after, S.locked_at, S.token_budget, S.tokens_used, S.cost_micro_usd, S.has_error,
    S.created_at, S.updated_at, S.completed_at, S.exported_at
  );
