import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const source = readFileSync(join(process.cwd(), "src/components/homepage/cerebro-live-demo.tsx"), "utf8");

test("the Cerebro demo card never shows empty Waiting rows", () => {
  // Only the code comment may mention it; no visible text may say "Waiting".
  const visible = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.equal(/Waiting/.test(visible), false);
});

test("the Cerebro demo card opens on the filled-in example, in the first HTML", () => {
  assert.match(source, /useState<Mode>\("example"\)/);
  assert.match(source, /useState<Turn\[\]>\(EXAMPLE\.turns\)/);
  assert.match(source, /useState<Handoff>\(EXAMPLE\.handoff\)/);
  assert.match(source, /useState\(EXAMPLE\.followUp\)/);
});

test("the example is labeled as an example and keeps the disclaimers", () => {
  assert.match(source, /"Example"/);
  assert.match(source, /It is not a credit decision\./);
  assert.match(source, /Marketing technology only — not a commitment to lend\./);
});
