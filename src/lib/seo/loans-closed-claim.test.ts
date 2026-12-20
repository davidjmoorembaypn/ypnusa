import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Dec 2026: the founder's closed-loan count is stated as "over 1,000" (or "1,000+" where space is
// tight), in copy and in structured data alike. The old "2,000+" figure must not come back.
const OLD_CLAIM = /2,?000\+?\s+(home\s+)?loans|more than 2,000 (home )?loans|2,000\+\s*(<[^>]*>\s*)?loans/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx?|json|md)$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

test("no page or schema repeats the old 2,000+ loans-closed claim", () => {
  const hits = files("src").filter((path) => OLD_CLAIM.test(readFileSync(path, "utf8").replace(/\s+/g, " ")));
  assert.deepEqual(hits, []);
});

test("founder structured data states over 1,000 loans closed", () => {
  const source = readFileSync("src/lib/seo/founder-credentials.ts", "utf8");
  assert.match(source, /over 1,000 (home )?loans closed/);
});
