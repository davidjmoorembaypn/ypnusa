// The release build prepends hostinger/server-preamble.js to Next's standalone server.js. It must
// set KEEP_ALIVE_TIMEOUT before Next reads it. Without it Node closes idle connections after 5 to 6
// seconds while Apache is still reusing them, and visitors get random "502 Proxy Error" pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect, type Socket } from "node:net";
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

test("the app stops within seconds under traffic, even with the long keep-alive", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "stop-"));
  const server = path.join(dir, "server.cjs");
  // Like Next's standalone server: on SIGTERM, close and wait for every connection to end.
  writeFileSync(server, `process.chdir(__dirname)
const currentPort = 0
const http = require('http')
const s = http.createServer((q, r) => setTimeout(() => r.end('ok'), 400))
s.keepAliveTimeout = parseInt(process.env.KEEP_ALIVE_TIMEOUT, 10)
s.listen(currentPort, '127.0.0.1', () => console.log('port=' + s.address().port))
process.on('SIGTERM', () => s.close(() => process.exit(143)))
`);
  const injected = spawnSync(process.execPath, ["scripts/inject-server-preamble.mjs", server], { encoding: "utf8" });
  assert.equal(injected.status, 0, injected.stderr);
  const child = spawn(process.execPath, [server], {
    env: { NODE_ENV: "production", PATH: process.env.PATH ?? "", SESSION_SECRET: "test" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let socket: Socket | undefined;
  try {
    const port = await new Promise<number>((resolve) => {
      child.stdout.on("data", (chunk: Buffer) => {
        const match = /port=(\d+)/.exec(chunk.toString());
        if (match) resolve(Number(match[1]));
      });
    });
    // One request is being answered while the app is told to stop; its connection is then idle.
    socket = connect(port, "127.0.0.1");
    socket.on("error", () => {});
    socket.resume();
    socket.write("GET / HTTP/1.1\r\nHost: x\r\nConnection: keep-alive\r\n\r\n");
    await new Promise((resolve) => setTimeout(resolve, 150));
    const exited = new Promise<number | null>((resolve) => child.on("exit", (code) => resolve(code)));
    child.kill("SIGTERM");
    const code = await Promise.race([exited, new Promise<string>((resolve) => setTimeout(() => resolve("still running"), 5_000).unref())]);
    assert.equal(code, 143);
  } finally {
    socket?.destroy();
    child.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
});
