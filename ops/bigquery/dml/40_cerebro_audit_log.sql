-- cerebro_audit_log: staging -> analytics_prod (strictly append-only, idempotent).
--
-- The audit log is never changed or removed, here or in Postgres. This script only inserts rows
-- whose audit_id the target does not have yet: no UPDATE, no DELETE, no MERGE. Re-running a load,
-- or an overlapping one, inserts nothing twice. Run loads one at a time (the scheduled runner
-- does), because two loads running at the same moment could both pass the NOT EXISTS check.
--
-- PROVISIONAL: #458 and draft #457 store different audit columns. The export maps either onto the
-- columns below; revisit once one of them is merged.
--
-- Assumed tables (DDL not in this repo yet; see README.md):
--   analytics_prod_staging.cerebro_audit_log  overwritten by each load, not partitioned
--   analytics_prod.cerebro_audit_log          PARTITION BY DATE(created_at), CLUSTER BY action,
--                                             require_partition_filter = TRUE
-- Columns: audit_id INT64 (key), created_at TIMESTAMP, actor_type STRING, action STRING,
--   decision STRING, channel STRING, job_id STRING, officer_hash STRING, cost_micro_usd INT64,
--   exported_at TIMESTAMP.
-- No PII or secrets: the free-form metadata/detail, message text, lead ids and raw officer or
-- user ids are never exported; officer_hash is a keyed hash made before export.
--
-- Run as one script: bq query --use_legacy_sql=false --location=<dataset location> < this file

DECLARE range_start TIMESTAMP;
DECLARE range_end TIMESTAMP;

SET (range_start, range_end) = (
  SELECT AS STRUCT
    TIMESTAMP_TRUNC(MIN(created_at), DAY),
    TIMESTAMP_ADD(TIMESTAMP_TRUNC(MAX(created_at), DAY), INTERVAL 1 DAY)
  FROM `analytics_prod_staging.cerebro_audit_log`
);

IF range_start IS NULL THEN
  RETURN;
END IF;

INSERT INTO `analytics_prod.cerebro_audit_log` (
  audit_id, created_at, actor_type, action, decision, channel, job_id, officer_hash,
  cost_micro_usd, exported_at
)
SELECT
  S.audit_id, S.created_at, S.actor_type, S.action, S.decision, S.channel, S.job_id,
  S.officer_hash, S.cost_micro_usd, S.exported_at
FROM (
  SELECT
    audit_id, created_at, actor_type, action, decision, channel, job_id, officer_hash,
    cost_micro_usd, exported_at
  FROM `analytics_prod_staging.cerebro_audit_log`
  WHERE audit_id IS NOT NULL
    AND created_at IS NOT NULL
  -- The overlap window can stage one entry twice: keep one copy.
  QUALIFY ROW_NUMBER() OVER (PARTITION BY audit_id ORDER BY exported_at DESC) = 1
) AS S
WHERE NOT EXISTS (
  SELECT 1
  FROM `analytics_prod.cerebro_audit_log` AS T
  WHERE T.audit_id = S.audit_id
    -- An entry's created_at never changes, so an existing copy is inside the staged day range.
    -- The range prunes the target scan and satisfies require_partition_filter.
    AND T.created_at >= range_start
    AND T.created_at < range_end
);
