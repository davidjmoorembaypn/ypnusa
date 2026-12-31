#!/usr/bin/env node
// Sends a short health report to the site's private bucket every 5 minutes, so problems can be
// read without a way into the server. No private values and no visitor data.
import { existsSync, readlinkSync, rmSync, statfsSync } from "node:fs";
import { basename } from "node:path";
import { names } from "../lib/config.mjs";
import { P, config, healthy, readText, sh, state, writeSafely } from "./common.mjs";

const c = config();
const settings = state("settings");
const update = state("update");
const problems = [...(settings.problems ?? [])];
const up = await healthy(c, { tries: 2 });
if (!up) problems.push("the site is not answering on the server");
if (update.result && !/ is live( and is the newest)?$/.test(update.result)) problems.push(update.result);
const disk = statfsSync(P.site);
const free = Math.round((disk.bavail / disk.blocks) * 100);
if (free < 15) problems.push(`the disk is nearly full (${free}% free)`);
const old = (at, minutes) => at && Date.now() - Date.parse(at) > minutes * 60_000;
if (old(settings.at, 30)) problems.push(`settings were last checked at ${settings.at}`);
const lastBackup = readText(`${P.state}/last-backup`).trim();
if (old(lastBackup, 180)) problems.push(`the last backup is from ${lastBackup}`);
if (existsSync(`${P.state}/cert.failed`)) problems.push("the certificate could not be made; it is tried again every hour");

const current = `${P.site}/current`;
const file = `${P.state}/report.json`;
writeSafely(file, JSON.stringify({
  at: new Date().toISOString(),
  site: c.name,
  up,
  release: existsSync(current) ? basename(readlinkSync(current)) : null,
  update: update.result ?? null,
  settingsCheckedAt: settings.at ?? null,
  lastBackup: lastBackup || null,
  diskFreePercent: free,
  problems,
}, null, 2));
await sh("aws", ["s3", "cp", "--only-show-errors", "--region", c.region, file, `s3://${names(c).bucket}/status/server.json`]);
rmSync(file, { force: true });
console.log(`status: sent (${problems.length} problem(s))`);
