#!/usr/bin/env node
// Installs the newest GitHub release of the site. If the new one does not work, the old one
// goes back by itself. Runs every 10 minutes.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync } from "node:fs";
import { basename } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { P, config, healthy, readText, saveState, sh, state } from "./common.mjs";

const c = config();
const s = { failed: {}, ...state("update") };
const API = process.env.SITE_GITHUB_API ?? "https://api.github.com";
const token = readText(P.token).trim();
const headers = { "User-Agent": "site-kit", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
const finish = (result, code = 0) => {
  saveState("update", { ...s, at: new Date().toISOString(), result });
  console.log(`update: ${result}`);
  process.exit(code);
};

const current = `${P.site}/current`;
const live = existsSync(current) ? readlinkSync(current) : "";
const liveTag = live ? basename(live) : "";

const res = await fetch(`${API}/repos/${c.repo}/releases/latest`, { headers, signal: AbortSignal.timeout(30_000) }).catch(() => null);
if (!res?.ok) finish(`could not read the newest release (${res?.status ?? "no answer"})${res?.status === 404 ? "; no release yet, or the code is private and needs GITHUB_READ_TOKEN" : ""}`, 1);
const release = await res.json();
const tag = String(release.tag_name);
if (!/^app-build-[0-9a-f]{7,40}$/.test(tag)) finish(`the newest release is called "${tag.slice(0, 60)}"; it should be app-build-<commit>`, 1);
if (tag === liveTag) finish(`${tag} is live and is the newest`);
if ((s.failed[tag] ?? 0) >= 3) finish(`${tag} failed 3 times and is not tried again; ${liveTag || "nothing"} stays live`, 1);

const work = mkdtempSync(`${P.site}/releases/.new-`);
process.on("exit", () => rmSync(work, { recursive: true, force: true }));
const dest = `${P.site}/releases/${tag}`;

try {
  const download = async (name) => {
    const asset = release.assets?.find((a) => a.name === name);
    if (!asset) throw new Error(`the release has no ${name}`);
    const r = await fetch(asset.url, { headers: { ...headers, Accept: "application/octet-stream" }, signal: AbortSignal.timeout(600_000) });
    if (!r.ok) throw new Error(`download of ${name} answered ${r.status}`);
    await pipeline(Readable.fromWeb(r.body), createWriteStream(`${work}/${name}`));
  };
  await download("app-build.tar.gz");
  await download("app-build.tar.gz.sha256");
  const hash = createHash("sha256");
  await pipeline(createReadStream(`${work}/app-build.tar.gz`), hash);
  if (!readFileSync(`${work}/app-build.tar.gz.sha256`, "utf8").startsWith(hash.digest("hex"))) throw new Error("the download does not match its checksum");
  mkdirSync(`${work}/x`);
  await sh("tar", ["-xzf", `${work}/app-build.tar.gz`, "-C", `${work}/x`, "--no-same-owner"]);
  if (!existsSync(`${work}/x/nodejs/server.js`)) throw new Error("the release has no nodejs/server.js");
  if (existsSync(P.data) && readdirSync(P.data).length) await sh("bash", [`${P.kit}/server/backup.sh`]);
  rmSync(dest, { recursive: true, force: true });
  renameSync(`${work}/x/nodejs`, dest);
  // The site may write its page cache, but not its own program files.
  mkdirSync(`${dest}/.next`, { recursive: true });
  await sh("chown", ["-R", process.env.SITE_OWNER ?? "site:site", `${dest}/.next`]);
} catch (e) {
  s.failed[tag] = (s.failed[tag] ?? 0) + 1;
  finish(`${tag} was not installed: ${e.message}. ${liveTag || "Nothing"} stays live`, 1);
}

const point = (target) => {
  rmSync(`${current}.new`, { force: true });
  symlinkSync(target, `${current}.new`);
  renameSync(`${current}.new`, current);
};
const restart = () => sh("systemctl", ["restart", "site.service"]).then(() => true, () => false);

point(dest);
const commit = tag.slice("app-build-".length);
if ((await restart()) && (await healthy(c, { commit }))) {
  s.failed = {};
  const keep = readdirSync(`${P.site}/releases`)
    .filter((d) => d.startsWith("app-build-") && d !== tag && d !== liveTag)
    .sort((a, b) => statSync(`${P.site}/releases/${b}`).mtimeMs - statSync(`${P.site}/releases/${a}`).mtimeMs);
  for (const d of keep.slice(1)) rmSync(`${P.site}/releases/${d}`, { recursive: true, force: true });
  finish(`${tag} is live`);
}

s.failed[tag] = 3; // it ran and did not work, so trying again would only interrupt visitors
if (!live) {
  rmSync(current, { force: true });
  await sh("systemctl", ["stop", "site.service"]).catch(() => {});
  finish(`${tag} did not start, and there is no earlier release to go back to`, 1);
}
point(live);
await restart();
const back = await healthy(c);
rmSync(dest, { recursive: true, force: true });
finish(back ? `${tag} did not work, so ${liveTag} was put back` : `SITE DOWN: ${tag} did not work and ${liveTag} did not start again`, 1);
