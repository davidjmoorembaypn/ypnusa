-- mlo_territory_events: staging -> analytics_prod (append-only, idempotent).
--
-- Territory events never change once they happen (a ZIP code claimed, released, checked), so this
-- only inserts events the target does not already have. Re-running the same load, or a load that
-- overlaps the previous one (the export's 5-minute overlap window), inserts nothing twice.
--
-- Assumed tables (DDL not in this repo yet; see README.md):
--   analytics_prod_staging.mlo_territory_events  overwritten by each load, not partitioned
--   analytics_prod.mlo_territory_events          PARTITION BY event_date, CLUSTER BY zip, event_type,
--                                                require_partition_filter = TRUE
-- Columns: event_id STRING (key), event_type STRING, event_timestamp TIMESTAMP, event_date DATE,
--   zip STRING, source STRING, release_reason STRING, holder_hash STRING, amount_cents INT64,
--   exported_at TIMESTAMP.
-- No PII: holder_hash is a keyed hash made before export; no emails, names, phone numbers, raw
-- customer ids or free-form payloads are loaded.
--
-- Run as one script: bq query --use_legacy_sql=false --location=<dataset location> < this file

DECLARE min_date DATE;
DECLARE max_date DATE;

SET (min_date, max_date) = (
  SELECT AS STRUCT MIN(event_date), MAX(event_date)
  FROM `analytics_prod_staging.mlo_territory_events`
);

-- Nothing staged: stop before touching the target.
IF min_date IS NULL THEN
  RETURN;
END IF;

MERGE `analytics_prod.mlo_territory_events` AS T
USING (
  SELECT
    event_id, event_type, event_timestamp, event_date, zip, source,
    release_reason, holder_hash, amount_cents, exported_at
  FROM `analytics_prod_staging.mlo_territory_events`
  WHERE event_id IS NOT NULL
    AND event_date IS NOT NULL
  -- The overlap window can stage one event twice: keep the latest export of it.
  QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY exported_at DESC) = 1
) AS S
-- The date range limits the target scan to the staged partitions (partition pruning) and satisfies
-- require_partition_filter. An event's event_date never changes, so a match is always in range.
ON T.event_id = S.event_id
  AND T.event_date BETWEEN min_date AND max_date
WHEN NOT MATCHED BY TARGET THEN
  INSERT (
    event_id, event_type, event_timestamp, event_date, zip, source,
    release_reason, holder_hash, amount_cents, exported_at
  )
  VALUES (
    S.event_id, S.event_type, S.event_timestamp, S.event_date, S.zip, S.source,
    S.release_reason, S.holder_hash, S.amount_cents, S.exported_at
  );
