import path from "node:path";

/**
 * Where Cerebro's governance files live at runtime.
 *
 * Config: `config/cerebro/` under the app folder, or CEREBRO_CONFIG_DIR. The copies in the repo are
 * also compiled into the build as the starting "last known good", so a release that ships without
 * the folder still runs with the reviewed defaults.
 *
 * Audit log and pending approvals: CEREBRO_LOG_DIR when set; otherwise `cerebro-logs/` inside
 * LOANPILOT_DATA_DIR (the server's persistent data folder, so a deploy keeps them); otherwise
 * `logs/` under the app folder (local development).
 */
export function cerebroConfigDir(): string {
  const configured = process.env.CEREBRO_CONFIG_DIR?.trim();
  if (configured) return path.resolve(/*turbopackIgnore: true*/ configured);
  // resolve("config", ...) rather than cwd() + join: the build's file tracer treats a
  // process.cwd() join as "the whole project" (see dataDir in src/lib/db.ts).
  return path.resolve(/*turbopackIgnore: true*/ "config", "cerebro");
}

export function cerebroLogDir(): string {
  const configured = process.env.CEREBRO_LOG_DIR?.trim();
  if (configured) return path.resolve(/*turbopackIgnore: true*/ configured);
  // On the server the main store lives outside the release folder (LOANPILOT_DATA_DIR); keep the
  // audit log and pending approvals beside it so a deploy does not reset them.
  const dataDir = process.env.LOANPILOT_DATA_DIR?.trim();
  if (dataDir) return path.join(/*turbopackIgnore: true*/ dataDir, "cerebro-logs");
  return path.resolve(/*turbopackIgnore: true*/ "logs");
}

export function auditLogPath(): string {
  return path.join(cerebroLogDir(), "cerebro-audit.jsonl");
}

export function pendingActionsPath(): string {
  return path.join(cerebroLogDir(), "cerebro-hitl-pending.json");
}
