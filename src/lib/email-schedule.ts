import { logApiError } from "@/lib/http";

/**
 * The site's own clock for everything it sends or prepares on a schedule. Every 5 minutes, on the
 * live server, it runs Cerebro's pass (src/lib/cerebro-dispatch.ts) and then the follow-up run
 * (src/lib/automation-run.ts). It needs no timer or setting on the server, so a rebuilt server
 * starts with its emails on.
 *
 * Why the live server is recognised by its folder: the Dec 28 2026 server was built from the
 * standby's settings file, which carries CEREBRO_DISPATCH_DISABLED=true so that a standby holding a
 * copy of the borrowers never writes to them too. That silently turned off appointment reminders and
 * the morning catch-up on the live site. So on the live server that inherited setting no longer
 * counts; everywhere else it works as before.
 *
 * To stop all of it on the live server: YPN_EMAIL_SCHEDULE=off in /etc/ypnusa/app.env, then restart.
 */
const LIVE_SERVER_DIR = "/opt/ypnusa/";
const EVERY_MS = 5 * 60 * 1000;
const FIRST_RUN_MS = 90_000;

type EnvLike = Record<string, string | undefined>;

export interface SchedulePlan {
  cerebro: boolean;
  followUps: boolean;
}

/** The emergency stop. It holds for this clock and for POST /api/automation/process, which the server's timer calls. */
export function scheduledEmailsStopped(env: EnvLike = process.env): boolean {
  return env.YPN_EMAIL_SCHEDULE?.trim().toLowerCase() === "off";
}

/** What this process should run on its own. */
export function schedulePlan(env: EnvLike = process.env, cwd: string = process.cwd()): SchedulePlan {
  if (scheduledEmailsStopped(env)) return { cerebro: false, followUps: false };
  if (env.NODE_ENV === "production" && `${cwd}/`.startsWith(LIVE_SERVER_DIR)) return { cerebro: true, followUps: true };
  // A standby or a developer's machine: Cerebro's pass keeps its own switch, and follow-ups only go
  // out when something calls POST /api/automation/process.
  return { cerebro: env.CEREBRO_DISPATCH_DISABLED !== "true", followUps: false };
}

interface ScheduleState {
  timer?: ReturnType<typeof setInterval>;
  plan?: SchedulePlan;
  busy: boolean;
  lastRunAt?: string;
  lastRunOk?: boolean;
}

/** On globalThis because the start-up hook and the API routes are bundled as separate modules. */
function state(): ScheduleState {
  const holder = globalThis as typeof globalThis & { __ypnEmailSchedule?: ScheduleState };
  return (holder.__ypnEmailSchedule ??= { busy: false });
}

/** Runs `work` unless a scheduled run is already under way, so the server's timer and this clock never send twice. */
export async function runExclusively<T>(work: () => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }> {
  const shared = state();
  if (shared.busy) return { ran: false };
  shared.busy = true;
  try {
    return { ran: true, value: await work() };
  } finally {
    shared.busy = false;
  }
}

/** One scheduled run. A failure in one part never stops the other. */
export async function runSchedule(
  plan: SchedulePlan,
  parts: { cerebro: () => Promise<unknown>; followUps: () => Promise<unknown> } = {
    cerebro: async () => (await import("./cerebro-dispatch")).runCerebroPass(),
    followUps: async () => (await import("./automation-run")).runScheduledAutomation(),
  },
): Promise<void> {
  await runExclusively(async () => {
    let ok = true;
    for (const name of ["cerebro", "followUps"] as const) {
      if (!plan[name]) continue;
      try {
        await parts[name]();
      } catch (error) {
        ok = false;
        logApiError(`email-schedule ${name}`, error);
      }
    }
    state().lastRunAt = new Date().toISOString();
    state().lastRunOk = ok;
  });
}

export function startEmailSchedule(): void {
  const shared = state();
  if (shared.timer) return;
  const plan = schedulePlan();
  shared.plan = plan;
  if (!plan.cerebro && !plan.followUps) return;
  shared.timer = setInterval(() => void runSchedule(plan), EVERY_MS);
  shared.timer.unref?.();
  setTimeout(() => void runSchedule(plan), FIRST_RUN_MS).unref?.();
}

/** For /api/health: on/off and the time of the last run only. */
export function emailScheduleStatus() {
  const { plan, lastRunAt, lastRunOk } = state();
  return {
    followUps: plan?.followUps ? "on" : "off",
    cerebro: plan?.cerebro ? "on" : "off",
    lastRunAt: lastRunAt ?? null,
    lastRunOk: lastRunOk ?? null,
  };
}
