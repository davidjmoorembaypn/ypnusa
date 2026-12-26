import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Owner rule (CLAUDE.md): pages with a calculator, rates or lead projections say
// "not a commitment to lend" and that Cerebro never quotes or locks rates or
// makes credit decisions. The site-wide footer carries both.
const footer = readFileSync(fileURLToPath(new URL("./site-footer.tsx", import.meta.url)), "utf8")
  .replace(/\s+/g, " ");

test("footer carries the lending and Cerebro disclaimers", () => {
  assert.match(footer, /Marketing technology only — not a commitment to lend\./);
  assert.match(footer, /Cerebro never quotes or locks rates or makes credit decisions\./);
});
