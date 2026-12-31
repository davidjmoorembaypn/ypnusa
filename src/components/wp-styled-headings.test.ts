import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// Imported pages with their own stylesheet (/contact, /loan-types, ...) must not fall back to
// Tailwind's reset, which renders an unsized h1 or h2 at body text size.
const css = readFileSync(join(process.cwd(), "src/components/wp-imported-page.css"), "utf8");

test("self-styled imported pages get a default h1 and h2 size, with zero specificity", () => {
  assert.match(css, /:where\(\.wp-styled\) :where\(h1\) \{\s*font-size: clamp\(/);
  assert.match(css, /:where\(\.wp-styled\) :where\(h2\) \{\s*font-size: clamp\(/);
});
