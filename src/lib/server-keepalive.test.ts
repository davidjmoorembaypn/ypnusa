// The release build prepends hostinger/server-preamble.js to Next's standalone server.js. It must
// set KEEP_ALIVE_TIMEOUT before Next reads it. Without it Node closes idle connections after 5 to 6
// seconds while Apache is still reusing them, and visitors get random "502 Proxy Error" pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// The lines of Next's generated standalone server.js that matter here.
const STANDALONE = `process.env.NODE_ENV = 'production'
process.chdir(__dirname)

const currentPort = parseInt(process.env.PORT, 10) || 3000

let keepAliveTimeout = parseInt(process.env.KEEP_ALIVE_TIMEOUT, 10)
console.log('keepAliveTimeout=' + keepAliveTimeout)
`;

function keepAliveSeenByNext(env: Record<string, string>): number {
  const dir = mkdtempSync(path.join(tmpdir(), "keepalive-"));
  try {
    const server = path.join(dir, "server.cjs");
    writeFileSync(server, STANDALONE);
    const injected = spawnSync(process.execPath, ["scripts/inject-server-preamble.mjs", server], { encoding: "utf8" });
    assert.equal(injected.status, 0, injected.stderr);
    // SESSION_SECRET is set on the live server and makes the preamble skip Hostinger's settings file.
    const run = spawnSync(process.execPath, [server], {
      encoding: "utf8",
      env: { NODE_ENV: "production", PATH: process.env.PATH ?? "", SESSION_SECRET: "test", ...env },
    });
    assert.equal(run.status, 0, run.stderr);
    return Number(/keepAliveTimeout=(\S+)/.exec(run.stdout)?.[1]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a release build keeps idle connections open far longer than Node's 5 second default", () => {
  assert.equal(keepAliveSeenByNext({}), 3_600_000);
});

test("KEEP_ALIVE_TIMEOUT in the server's settings still wins", () => {
  assert.equal(keepAliveSeenByNext({ KEEP_ALIVE_TIMEOUT: "65000" }), 65_000);
});

test("Next's standalone server still reads KEEP_ALIVE_TIMEOUT", () => {
  assert.match(readFileSync("node_modules/next/dist/build/utils.js", "utf8"), /process\.env\.KEEP_ALIVE_TIMEOUT/);
});
