// Shared by the server's own jobs.
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = process.env.SITE_ROOT ?? "";
export const P = {
  kit: join(dirname(fileURLToPath(import.meta.url)), ".."),
  site: `${root}/opt/site`,
  env: `${root}/etc/site/app.env`,
  token: `${root}/etc/site/github-token`,
  state: `${root}/var/lib/site-kit`,
  data: `${root}/var/lib/site`,
};
export const config = () => JSON.parse(readFileSync(process.env.SITE_JSON ?? join(P.kit, "site.json"), "utf8"));

export const sh = (cmd, args) =>
  new Promise((resolve, reject) =>
    execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout);
      // Only the tool's own error text, never its output, which can hold private values.
      reject(new Error(`${cmd} ${args[0] ?? ""} failed: ${String(stderr || err.code).trim().slice(0, 400)}`));
    }),
  );

export function readText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return "";
    throw e;
  }
}
export function writeSafely(file, text, mode = 0o600) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.new`, text, { mode });
  renameSync(`${file}.new`, file);
}
export const state = (name) => JSON.parse(readText(`${P.state}/${name}.json`) || "{}");
export const saveState = (name, value) => writeSafely(`${P.state}/${name}.json`, `${JSON.stringify(value, null, 2)}\n`);

const PORT = process.env.SITE_PORT ?? "3000";
/** True once the site answers its health page and its main pages. */
export async function healthy(c, { commit = "", tries = 20, wait = Number(process.env.SITE_WAIT_MS ?? 2000) } = {}) {
  const get = (p) => fetch(`http://127.0.0.1:${PORT}${p}`, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await get(c.healthPath);
      const body = await res.text();
      if (res.status !== 200) continue;
      let said = "";
      try {
        said = JSON.parse(body)?.build?.commit ?? "";
      } catch {}
      if (commit && said && !said.startsWith(commit) && !commit.startsWith(said)) continue;
      let good = true;
      for (const p of c.smokePaths) {
        const page = await get(p);
        await page.body?.cancel();
        good &&= page.status === 200;
      }
      if (good) return true;
    } catch {}
  }
  return false;
}
