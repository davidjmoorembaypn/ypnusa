import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emailScheduleStatus, runExclusively, runSchedule, schedulePlan } from "./email-schedule";

const LIVE = "/opt/ypnusa/releases/abc1234";
const on = { cerebro: true, followUps: true };
const off = { cerebro: false, followUps: false };

describe("the site's own email schedule", () => {
  it("runs both parts on the live server, even with the standby's setting carried over", () => {
    assert.deepEqual(schedulePlan({ NODE_ENV: "production" }, LIVE), on);
    assert.deepEqual(schedulePlan({ NODE_ENV: "production", CEREBRO_DISPATCH_DISABLED: "true" }, LIVE), on);
    assert.deepEqual(schedulePlan({ NODE_ENV: "production" }, "/opt/ypnusa"), on);
  });

  it("has one off switch that works everywhere", () => {
    assert.deepEqual(schedulePlan({ NODE_ENV: "production", YPN_EMAIL_SCHEDULE: "off" }, LIVE), off);
    assert.deepEqual(schedulePlan({ YPN_EMAIL_SCHEDULE: " OFF " }, "/home/dev/ypnusa"), off);
  });

  it("keeps a standby silent, and never sends follow-ups by itself off the live server", () => {
    const standby = "/home/u1/domains/app.ypnus.com/hbuilds/versions/9/nodejs";
    assert.deepEqual(schedulePlan({ NODE_ENV: "production", CEREBRO_DISPATCH_DISABLED: "true" }, standby), off);
    assert.equal(schedulePlan({ NODE_ENV: "production" }, standby).followUps, false);
    assert.equal(schedulePlan({ NODE_ENV: "production" }, "/opt/ypnusa-copy").followUps, false);
    assert.equal(schedulePlan({ NODE_ENV: "development" }, LIVE).followUps, false);
  });

  it("carries on with the follow-ups when Cerebro's pass fails, and says so", async () => {
    let followUps = 0;
    await runSchedule(on, { cerebro: async () => { throw new Error("boom"); }, followUps: async () => { followUps += 1; } });
    assert.equal(followUps, 1);
    assert.equal(emailScheduleStatus().lastRunOk, false);
    await runSchedule(on, { cerebro: async () => {}, followUps: async () => {} });
    assert.equal(emailScheduleStatus().lastRunOk, true);
  });

  it("never lets two runs overlap", async () => {
    let release = () => {};
    const first = runExclusively(() => new Promise<string>((resolve) => { release = () => resolve("done"); }));
    let ran = false;
    await runSchedule(on, { cerebro: async () => { ran = true; }, followUps: async () => { ran = true; } });
    assert.equal(ran, false);
    release();
    assert.deepEqual(await first, { ran: true, value: "done" });
    assert.deepEqual(await runExclusively(async () => 1), { ran: true, value: 1 });
  });
});
