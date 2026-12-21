-- cerebro_daily_spend: staging -> analytics_prod (mutable rows, idempotent upsert).
--
-- One row per day, kind of spend and scope; "spent" grows during the day. Deduplicated on
-- (spend_date, spend_kind, scope), newest updated_at wins, never overwritten by an older copy.
--
-- PROVISIONAL: #458 keys the Postgres table on (spend_date, kind) with one global cap; draft #457
-- keys it on (spend_date, resource, officer_id) with '*' for the global row. The export maps
-- either onto spend_kind ('llm' or 'sms') and scope ('*' = all officers, otherwise a keyed hash
-- of the officer id, never the raw id). Revisit once one of them is merged.
--
-- Assumed tables (DDL not in this repo yet; see README.md):
--   analytics_prod_staging.cerebro_daily_spend  overwritten by each load, not partitioned
--   analytics_prod.cerebro_daily_spend          PARTITION BY spend_date, CLUSTER BY spend_kind,
--                                               require_partition_filter = TRUE
-- Columns: spend_date DATE, spend_kind STRING, scope STRING (key together), cap_micro_usd INT64,
--   spent_micro_usd INT64, unit_count INT64, updated_at TIMESTAMP, exported_at TIMESTAMP.
--
-- Run as one script: bq query --use_legacy_sql=false --location=<dataset location> < this file

DECLARE min_date DATE;
DECLARE max_date DATE;

SET (min_date, max_date) = (
  SELECT AS STRUCT MIN(spend_date), MAX(spend_date)
  FROM `analytics_prod_staging.cerebro_daily_spend`
);

IF min_date IS NULL THEN
  RETURN;
END IF;

MERGE `analytics_prod.cerebro_daily_spend` AS T
USING (
  SELECT spend_date, spend_kind, scope, cap_micro_usd, spent_micro_usd, unit_count, updated_at, exported_at
  FROM `analytics_prod_staging.cerebro_daily_spend`
  WHERE spend_date IS NOT NULL
    AND spend_kind IS NOT NULL
    AND scope IS NOT NULL
    AND updated_at IS NOT NULL
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY spend_date, spend_kind, scope
    ORDER BY updated_at DESC, exported_at DESC
  ) = 1
) AS S
-- spend_date is the partition column and part of the key: the range prunes the target and
-- satisfies require_partition_filter.
ON T.spend_date = S.spend_date
  AND T.spend_kind = S.spend_kind
  AND T.scope = S.scope
  AND T.spend_date BETWEEN min_date AND max_date
WHEN MATCHED AND S.updated_at > T.updated_at THEN
  UPDATE SET
    cap_micro_usd = S.cap_micro_usd,
    spent_micro_usd = S.spent_micro_usd,
    unit_count = S.unit_count,
    updated_at = S.updated_at,
    exported_at = S.exported_at
WHEN NOT MATCHED BY TARGET THEN
  INSERT (spend_date, spend_kind, scope, cap_micro_usd, spent_micro_usd, unit_count, updated_at, exported_at)
  VALUES (S.spend_date, S.spend_kind, S.scope, S.cap_micro_usd, S.spent_micro_usd, S.unit_count, S.updated_at, S.exported_at);
