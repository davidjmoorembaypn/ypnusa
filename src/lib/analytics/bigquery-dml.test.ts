import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "ops", "bigquery", "dml");
const scripts = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => ({ name: f, sql: fs.readFileSync(path.join(DIR, f), "utf8") }));
/** The SQL with `--` comments removed, so notes about what is excluded don't trip the checks. */
const code = (sql: string) => sql.replace(/--[^\n]*/g, "");

test("all four load scripts are present", () => {
  assert.deepEqual(
    scripts.map((s) => s.name),
    ["10_mlo_territory_events.sql", "20_cerebro_jobs.sql", "30_cerebro_daily_spend.sql", "40_cerebro_audit_log.sql"],
  );
});

test("no personal data, free-form fields or secrets are named in the SQL", () => {
  const forbidden =
    /\b(email|phone|first_name|last_name|full_name|address|ssn|dob|payload|metadata|detail|last_error|proposed_text|decision_note|idempotency_key|locked_by|borrower_lead_id|crm_lead_id|officer_id|mlo_user_id|user_id|holder_key|subscription_id|stripe_customer_id|password|secret|token_value|api_key)\b/i;
  for (const s of scripts) assert.doesNotMatch(code(s.sql), forbidden, s.name);
});

test("the audit log script only inserts, guarded by NOT EXISTS on audit_id", () => {
  const sql = code(scripts.find((s) => s.name === "40_cerebro_audit_log.sql")!.sql);
  assert.doesNotMatch(sql, /\b(UPDATE|DELETE|MERGE|TRUNCATE|DROP)\b/i);
  assert.match(sql, /INSERT INTO `analytics_prod\.cerebro_audit_log`/);
  assert.match(sql, /WHERE NOT EXISTS \([\s\S]*T\.audit_id = S\.audit_id/);
});

test("no script deletes, truncates or drops anything", () => {
  for (const s of scripts) assert.doesNotMatch(code(s.sql), /\b(DELETE|TRUNCATE|DROP)\b|NOT MATCHED BY SOURCE/i, s.name);
});

test("mutable tables update only from a newer copy", () => {
  for (const name of ["20_cerebro_jobs.sql", "30_cerebro_daily_spend.sql"]) {
    const sql = code(scripts.find((s) => s.name === name)!.sql);
    assert.match(sql, /WHEN MATCHED AND S\.updated_at > T\.updated_at THEN/, name);
    assert.match(sql, /QUALIFY ROW_NUMBER\(\) OVER \([\s\S]*ORDER BY updated_at DESC/, name);
  }
});

test("every script stops on empty staging and bounds the target to the staged partitions", () => {
  const targetFilter: Record<string, RegExp> = {
    "10_mlo_territory_events.sql": /T\.event_date BETWEEN min_date AND max_date/,
    "20_cerebro_jobs.sql": /T\.created_at >= range_start\s+AND T\.created_at < range_end/,
    "30_cerebro_daily_spend.sql": /T\.spend_date BETWEEN min_date AND max_date/,
    "40_cerebro_audit_log.sql": /T\.created_at >= range_start\s+AND T\.created_at < range_end/,
  };
  for (const s of scripts) {
    const sql = code(s.sql);
    assert.match(sql, /IF (min_date|range_start) IS NULL THEN\s+RETURN;/, s.name);
    assert.match(sql, targetFilter[s.name], s.name);
    assert.match(sql, /QUALIFY ROW_NUMBER\(\)/, s.name);
  }
});
