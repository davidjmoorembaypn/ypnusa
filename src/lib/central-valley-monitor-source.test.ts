import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, get, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { BUNDLED_MONITOR, newestMonitor, type MonitorData } from "@/lib/central-valley-monitor";
import { CHECK_EVERY_MS, RETRY_AFTER_MS, createMonitorSource, downloadJson } from "@/lib/central-valley-monitor-source";

const settle = () => new Promise((resolve) => setImmediate(resolve));

async function withServer(handler: RequestListener, run: (url: string) => Promise<void>) {
  const server = createServer(handler).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

/** The bundled copy with one more month of both numbers, as next month's download would look. */
function nextMonth(data: MonitorData): MonitorData {
  const add = <T>(byMonth: Record<string, T>): Record<string, T> => {
    const last = Object.keys(byMonth).sort().at(-1) as string;
    const [y, m] = last.split("-").map(Number);
    return { ...byMonth, [new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7)]: byMonth[last] };
  };
  return { ...data, permits: add(data.permits), unemployment: add(data.unemployment) };
}

describe("Central Valley monitor download", () => {
  it("gives up when the answer never starts or stops halfway", async () => {
    await withServer(() => {}, async (url) => {
      await assert.rejects(downloadJson(url, 150, get), /no complete answer within 150 ms/);
    });
    await withServer((_, res) => res.writeHead(200, { "content-length": "9000" }).write('{"half":'), async (url) => {
      const started = Date.now();
      await assert.rejects(downloadJson(url, 150, get), /no complete answer within 150 ms/);
      assert.ok(Date.now() - started < 2_000);
    });
  });

  it("rejects an error page, a dropped connection, bad JSON and an answer that is too large", async () => {
    await withServer((_, res) => res.writeHead(404).end("no"), (url) => assert.rejects(downloadJson(url, 2_000, get), /answered 404/));
    await withServer((req) => req.socket.destroy(), (url) => assert.rejects(downloadJson(url, 2_000, get)));
    await withServer((_, res) => res.end("<html>"), (url) => assert.rejects(downloadJson(url, 2_000, get), SyntaxError));
    await withServer((_, res) => res.end("1".repeat(1_100_000)), (url) => assert.rejects(downloadJson(url, 2_000, get), /too large/));
  });

  it("reads a good answer", async () => {
    await withServer((_, res) => res.end(JSON.stringify(BUNDLED_MONITOR)), async (url) => {
      assert.deepEqual(await downloadJson(url, 2_000, get), JSON.parse(JSON.stringify(BUNDLED_MONITOR)));
    });
  });
});

describe("Central Valley monitor source", () => {
  it("answers at once and tries again later when a download never ends", () => {
    let clock = 1;
    let downloads = 0;
    const current = createMonitorSource(() => (downloads++, new Promise(() => {})), () => clock);
    assert.equal(current(), BUNDLED_MONITOR);
    assert.equal(current(), BUNDLED_MONITOR);
    assert.equal(downloads, 1);
    clock += RETRY_AFTER_MS;
    assert.equal(current(), BUNDLED_MONITOR);
    assert.equal(downloads, 2);
  });

  it("shows a new month once it has arrived, then waits for the next check", async () => {
    let clock = 1;
    let downloads = 0;
    const newer = nextMonth(BUNDLED_MONITOR);
    const current = createMonitorSource(async () => (downloads++, newer), () => clock);
    assert.equal(current(), BUNDLED_MONITOR);
    await settle();
    assert.equal(current(), newer);
    clock += CHECK_EVERY_MS - 1;
    current();
    assert.equal(downloads, 1);
    clock += 1;
    current();
    assert.equal(downloads, 2);
  });

  it("keeps the copy it has when the download fails, is invalid or is older", async () => {
    const quiet = console.warn;
    console.warn = () => {};
    try {
      const current = createMonitorSource(() => Promise.reject(new Error("down")), () => 1);
      current();
      await settle();
      assert.equal(current(), BUNDLED_MONITOR);
    } finally {
      console.warn = quiet;
    }
    const newer = nextMonth(BUNDLED_MONITOR);
    assert.equal(newestMonitor({ ...newer, permits: {} }, BUNDLED_MONITOR), BUNDLED_MONITOR);
    assert.equal(newestMonitor(BUNDLED_MONITOR, newer), newer);
    assert.equal(newestMonitor(newer, BUNDLED_MONITOR), newer);
  });

  it("no Central Valley page waits for a download", () => {
    for (const file of [
      "src/app/research/central-valley-housing-monitor/page.tsx",
      "src/app/research/central-valley-housing-monitor/data.csv/route.ts",
      "src/app/embed/central-valley/page.tsx",
    ]) {
      const source = readFileSync(file, "utf8");
      assert.match(source, /currentMonitor\(\)/, file);
      assert.doesNotMatch(source, /fetch\(|downloadJson|await currentMonitor/, file);
    }
    assert.doesNotMatch(readFileSync("src/lib/central-valley-monitor.ts", "utf8"), /fetch\(/);
  });
});
