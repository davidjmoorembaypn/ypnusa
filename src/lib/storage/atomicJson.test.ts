import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { appendJsonl, readJson, readJsonl, updateJson, updateJsonl, writeJsonAtomic } from "./atomicJson";

const dir = mkdtempSync(path.join(os.tmpdir(), "atomic-json-"));
after(() => rmSync(dir, { recursive: true, force: true }));

describe("atomicJson", () => {
  it("keeps every update when 200 run at once on one file", async () => {
    const file = path.join(dir, "counter.json");
    await Promise.all(Array.from({ length: 200 }, () => updateJson<{ n: number }, void>(file, { n: 0 }, (current) => ({ next: { n: current.n + 1 }, result: undefined }))));
    assert.deepEqual(await readJson(file, { n: -1 }), { n: 200 });
  });

  it("writes every appended line whole and in order", async () => {
    const file = path.join(dir, "log.jsonl");
    await Promise.all(Array.from({ length: 300 }, (_, i) => appendJsonl(file, { i, pad: "x".repeat(500) })));
    const records = await readJsonl<{ i: number }>(file);
    assert.equal(records.length, 300);
    assert.deepEqual(
      records.map((record) => record.i),
      Array.from({ length: 300 }, (_, i) => i),
    );
  });

  it("leaves no temporary file behind and creates missing folders", async () => {
    const file = path.join(dir, "nested", "deep", "value.json");
    await writeJsonAtomic(file, { ok: true });
    assert.deepEqual(readdirSync(path.dirname(file)), ["value.json"]);
  });

  it("returns the fallback for a missing file and skips a torn last line", async () => {
    assert.deepEqual(await readJson(path.join(dir, "missing.json"), { fresh: true }), { fresh: true });
    const file = path.join(dir, "torn.jsonl");
    writeFileSync(file, '{"a":1}\n{"a":2}\n{"a":');
    assert.deepEqual(await readJsonl(file), [{ a: 1 }, { a: 2 }]);
  });

  it("starts a fresh line when the file ends in a half-written record", async () => {
    const file = path.join(dir, "torn-append.jsonl");
    writeFileSync(file, '{"a":1}\n{"a":');
    await appendJsonl(file, { a: 2 });
    assert.deepEqual(await readJsonl(file), [{ a: 1 }, { a: 2 }]);
  });

  it("keeps the file usable after an update throws", async () => {
    const file = path.join(dir, "throws.json");
    await writeJsonAtomic(file, { n: 1 });
    await assert.rejects(
      updateJson<{ n: number }, void>(file, { n: 0 }, () => {
        throw new Error("boom");
      }),
    );
    assert.deepEqual(await readJson(file, { n: 0 }), { n: 1 });
    const changed = await updateJsonl<{ a: number }, number>(path.join(dir, "torn.jsonl"), (records) => ({ next: records.filter((r) => r.a !== 1), result: records.length }));
    assert.equal(changed, 2);
  });
});
