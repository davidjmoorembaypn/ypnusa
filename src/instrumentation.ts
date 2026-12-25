/**
 * Runs once when the server process starts (Next.js instrumentation hook), before it
 * serves any request. Loads the server's settings file so a deploy cannot silently lose
 * them - see src/lib/app-env.ts.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // First, before anything can log: mask borrower emails, phones and keys in every log line.
  const { installConsoleRedaction } = await import("./lib/log-redact");
  installConsoleRedaction();
  const { loadAppEnvFile } = await import("./lib/app-env");
  const names = loadAppEnvFile();
  if (names.length > 0) console.log(`[env] loaded ${names.length} setting(s) from the app settings file: ${names.join(", ")}`);
  // PostgreSQL, only when DATABASE_URL is set: prepare the tables and bring the data file and the
  // database in line, in the background (see src/lib/repositories). Never blocks startup.
  try {
    const { startPersistence } = await import("./lib/repositories");
    startPersistence();
  } catch (error) {
    console.error("[persistence] could not start", error);
  }
  // The event pipeline's background workers, only when YPN_EVENT_WORKERS and DATABASE_URL are
  // set (see docs/EVENT_PIPELINE.md). Never blocks startup.
  try {
    const { startEventPipeline } = await import("./lib/events/pipeline");
    startEventPipeline();
  } catch (error) {
    console.error("[events] could not start", error);
  }
  // Cerebro's site optimizer: checks its live changes every 10 minutes and runs weekly once
  // Search Console is connected (see src/lib/site-optimizer.ts). Never blocks startup.
  try {
    const { startSiteOptimizerSchedule } = await import("./lib/site-optimizer");
    startSiteOptimizerSchedule();
  } catch (error) {
    console.error("[site-optimizer] could not start", error);
  }
  // Cerebro's borrower follow-ups: every 5 minutes, emails what is due under the consent and
  // compliance checks (see src/lib/cerebro-dispatch.ts). Never blocks startup.
  try {
    const { startCerebroDispatchSchedule } = await import("./lib/cerebro-dispatch");
    startCerebroDispatchSchedule();
  } catch (error) {
    console.error("[cerebro-dispatch] could not start", error);
  }
  // The send gate's upkeep, only with CEREBRO_GATE_MODE=shadow or enforce (docs/CEREBRO_COMPLIANCE.md):
  // copies consents and STOPs to the database every 5 minutes. Never blocks startup.
  try {
    const { startGateUpkeep } = await import("./lib/cerebro-gate/upkeep");
    startGateUpkeep();
  } catch (error) {
    console.error("[cerebro-gate] could not start", error);
  }
}
