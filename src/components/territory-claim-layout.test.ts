import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The ZIP code check row is used in narrow cards (homepage hero, /pricing). With a no-wrap row,
// a min-w-0 input and a shrink-0 button, the box shrank to about 78px and cut off a typed ZIP code.
const source = readFileSync(fileURLToPath(new URL("./territory-claim.tsx", import.meta.url)), "utf8").replace(/\s+/g, " ");

test("ZIP code check row wraps instead of squeezing the ZIP code box", () => {
  assert.match(source, /className="mt-3 flex flex-wrap gap-2 sm:gap-3"/);
});

test("ZIP code box keeps room for a full 5-digit ZIP code", () => {
  assert.match(source, /placeholder="e\.g\. 93618" className="[^"]*\bmin-w-\[8\.5rem\] flex-\[999_1_8\.5rem\]/);
  assert.doesNotMatch(source, /placeholder="e\.g\. 93618" className="[^"]*\bmin-w-0\b/);
});

test("check button fills the row when it wraps", () => {
  assert.match(source, /className=\{`min-h-\[52px\] shrink-0 grow whitespace-nowrap/);
});
