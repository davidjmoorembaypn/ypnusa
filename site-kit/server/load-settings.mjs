#!/usr/bin/env node
// Copies this site's private settings from AWS to the server and restarts the site if they
// changed. Runs every 5 minutes, so nobody has to send the server a command. Never prints a value.
import { existsSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { names, wantedSettings } from "../lib/config.mjs";
import { checkValue, envLine } from "../lib/settings.mjs";
import { P, config, healthy, readText, saveState, sh, state, writeSafely } from "./common.mjs";

const c = config();
const base = names(c).settings;
const out = await sh("aws", ["ssm", "get-parameters-by-path", "--path", base, "--with-decryption", "--region", c.region, "--output", "json", "--no-cli-pager"]);
const stored = new Map((JSON.parse(out).Parameters ?? []).map((p) => [p.Name.slice(base.length), p.Value]));

const before = readText(P.env);
const oldLine = (name) => before.split("\n").find((l) => l.startsWith(`${name}=`));
const specs = new Map(wantedSettings(c).map((s) => [s.name, s]));

if (!stored.size) throw new Error("AWS returned no settings at all; kept what is here");

const lines = [
  envLine("NODE_ENV", "production"),
  envLine("PORT", "3000"),
  envLine("HOSTNAME", "127.0.0.1"),
  envLine("SITE_URL", names(c).url),
  envLine(c.dataDirSetting, P.data),
  ...Object.entries(c.plainSettings).map(([k, v]) => envLine(k, v)),
];
const problems = [];
let token = "";
for (const [name, spec] of specs) {
  if (!stored.has(name)) {
    if (spec.required) problems.push(`${name} is missing`);
    continue;
  }
  const r = checkValue(name, stored.get(name), spec);
  if (!r.ok) {
    problems.push(`${name} was not used: ${r.problem}`);
    const keep = oldLine(name);
    if (keep) lines.push(keep);
    if (spec.serverOnly) token = readText(P.token).trim();
  } else if (spec.serverOnly) token = r.value;
  else lines.push(envLine(name, r.value));
}
for (const name of stored.keys()) if (!specs.has(name)) problems.push(`${name} is saved in AWS but not listed in the site file, so it is not used`);

if (token) writeSafely(P.token, token);
else rmSync(P.token, { force: true });

const next = `${lines.join("\n")}\n`;
const hash = createHash("sha256").update(next).digest("hex");
const last = state("settings");
const report = (extra) => saveState("settings", { at: new Date().toISOString(), problems, refused: last.refused, ...extra });

if (next === before) {
  report();
  console.log("settings: nothing new");
} else if (last.refused === hash) {
  problems.push("the newest settings stopped the site from starting, so the earlier ones are in use");
  report();
  console.log("settings: still the set that failed before; not tried again");
} else {
  const running = existsSync(`${P.site}/current/server.js`);
  const wasHealthy = running && (await healthy(c, { tries: 1 }));
  writeSafely(P.env, next);
  if (running) {
    await sh("systemctl", ["restart", "site.service"]).catch(() => {});
    if (!(await healthy(c)) && wasHealthy && before) {
      writeSafely(P.env, before);
      await sh("systemctl", ["restart", "site.service"]);
      problems.push("the newest settings stopped the site from starting, so the earlier ones are in use");
      report({ refused: hash });
      console.error("settings: the site did not start with them; put the earlier ones back");
      process.exit(1);
    }
  }
  report({ refused: undefined });
  console.log(`settings: updated${running ? " and the site restarted" : ""}`);
}
