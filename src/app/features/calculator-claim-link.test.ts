import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// /features has no ZIP code check of its own, so the calculator's "Check & claim my ZIP code"
// button must go to the homepage check, not to an #claim anchor that isn't on this page.
test("the /features calculator claim button goes to a ZIP code check that exists", () => {
  const page = readFileSync(join(process.cwd(), "src/app/features/page.tsx"), "utf8");
  const tag = page.match(/<ClientCalculatorPreview[^>]*\/>/)?.[0] ?? "";
  assert.ok(tag, "the calculator is on /features");
  if (!page.includes('id="claim"')) assert.match(tag, /claimHref="\/#claim"/);
});
