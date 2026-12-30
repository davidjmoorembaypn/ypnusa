import { googleOAuthConfigured } from "@/lib/google-calendar";
import { googleSignInConfigured } from "@/lib/google-signin";
import { backupHealth } from "@/lib/backup-status";
import { piiEncryptionStatus } from "@/lib/crypto/pii";
import { storageMode } from "@/lib/db";
import { gateStatus } from "@/lib/cerebro-gate/live";
import { emailScheduleStatus } from "@/lib/email-schedule";
import { eventPipelineStatus } from "@/lib/events/pipeline";
import { jsonError, jsonOk, logApiError } from "@/lib/http";
import { persistenceStatus } from "@/lib/repositories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Public endpoint: report storage health only, never server paths or raw error text
    // (the storage layer already logs the details when the error occurs).
    const { persistent, error, unavailable, sizeBytes, headroom } = storageMode();
    const database = persistenceStatus();

    return jsonOk({
      service: "ypnusa-app",
      storage: {
        persistent,
        degraded: Boolean(error) || unavailable,
        // True while the data file exists but cannot be read: reads and writes are refused, not faked.
        unavailable,
        // Size of the single data file, and how close it is to the size at which it can no
        // longer be saved ("ok" under 64 MB, "warn" under 256 MB, then "critical").
        sizeMb: Math.round((sizeBytes / (1024 * 1024)) * 10) / 10,
        headroom,
        piiEncryption: piiEncryptionStatus(),
      },
      // Whether the hourly data backup is running (aws/ops/ypnusa-backup.sh). "unknown" means the
      // backup tool is not installed on this server or has never run. Times and on/off only.
      backup: backupHealth(),
      // The move to PostgreSQL (see docs/POSTGRES_PHASE1.md). Modes and counts only: never a
      // host name, a record or an error message. "json" for both means the data file alone.
      database: {
        configured: database.configured,
        ready: database.ready,
        ledger: database.ledger,
        subscriptions: database.subscriptions,
        // null until the two stores have been compared since this process started.
        parityClean: database.parity?.clean ?? null,
        parityMismatches: database.parity?.mismatches ?? null,
        // When the stores were last compared (every 5 minutes while PostgreSQL is kept in step).
        parityCheckedAt: database.parity?.checkedAt ?? null,
        // True while the data file's copy (the rollback target) missed a write PostgreSQL decided.
        dataFileBehind: database.dataFileBehind,
        mirrorFailures: database.mirrorFailures,
        writeFailures: database.writeFailures,
        // Payment-flow tries that found PostgreSQL asleep or unreachable and tried again (bounded, with backoff).
        connectionRetries: database.connectionRetries,
        readMismatches: database.readMismatches,
        ledgerMismatches: database.ledgerMismatches,
        // Counts the first ZIP code check after a quiet spell too, so a slow rise is normal.
        ledgerFallbacks: database.ledgerFallbacks,
        // Reloads of the ZIP code ledger from PostgreSQL that failed. Above 0 and rising is a real problem.
        ledgerRefreshFailures: database.ledgerRefreshFailures,
        // True when PostgreSQL was told to take charge but the copy from the data file left plans
        // it could not store or ZIP code claims it refused. Payment events wait until that is fixed.
        handoverBlocked: database.handoverBlocked,
        // Differences the 5-minute comparison found after start-up, counted before they are repaired.
        driftDetected: database.driftDetected,
        // What the last full copy between the stores could not carry over.
        unstorableRecords: database.unstorableRecords,
        refusedClaims: database.refusedClaims,
        // Stripe subscriptions with more than one plan record.
        duplicateStripeSubscriptions: database.duplicateStripeSubscriptions,
        // How long PostgreSQL writes, reads and copies take, in milliseconds, since this process started.
        latencyMs: database.latency,
      },
      // The event pipeline's background workers (see docs/EVENT_PIPELINE.md). Counts and times
      // only. An empty "workers" list means it is off, which is the default.
      events: eventPipelineStatus(),
      // Cerebro's send gate for texts (see docs/CEREBRO_COMPLIANCE.md). "off" is the default.
      cerebroGate: gateStatus(),
      // Whether outgoing email (Cerebro's borrower follow-ups, lead alerts) can send. On/off only.
      email: process.env.RESEND_API_KEY?.trim() ? "on" : "off",
      // The site's own clock for scheduled emails (src/lib/email-schedule.ts). On/off and times only.
      emailSchedule: emailScheduleStatus(),
      // Whether the Google login (Continue with Google, Connect Google Calendar) is set up. On/off only.
      google: googleOAuthConfigured() ? "on" : googleSignInConfigured() ? "signin-only" : "off",
      build: { commit: process.env.APP_COMMIT, builtAt: process.env.APP_BUILT_AT },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logApiError("/api/health", error);
    return jsonError("Health check failed.", 500, "HEALTH_CHECK_FAILED");
  }
}
