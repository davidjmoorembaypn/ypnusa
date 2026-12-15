import path from "node:path";

/**
 * Where Cerebro's governance files live at runtime.
 *
 * Config: `config/cerebro/` under the app folder, or CEREBRO_CONFIG_DIR. The copies in the repo are
 * also compiled into the build as the starting "last known good", so a release that ships without
 * the folder still runs with the reviewed defaults.
 *
 * Audit log and pending approvals: `logs/` under the app folder, or CEREBRO_LOG_DIR. On the server,
 * point CEREBRO_LOG_DIR at a folder outside the release directory so a deploy does not start a new
 * log (the main store does the same with LOANPILOT_DATA_DIR).
 */
function appRoot(): string {
  // turbopackIgnore: resolved at runtime; without it the build traces the whole project folder.
  return /*turbopackIgnore: true*/ process.cwd();
}

export function cerebroConfigDir(): string {
  const configured = process.env.CEREBRO_CONFIG_DIR?.trim();
  return configured ? path.resolve(configured) : path.join(appRoot(), "config", "cerebro");
}

export function cerebroLogDir(): string {
  const configured = process.env.CEREBRO_LOG_DIR?.trim();
  return configured ? path.resolve(configured) : path.join(appRoot(), "logs");
}

export function auditLogPath(): string {
  return path.join(cerebroLogDir(), "cerebro-audit.jsonl");
}

export function pendingActionsPath(): string {
  return path.join(cerebroLogDir(), "cerebro-hitl-pending.json");
}
