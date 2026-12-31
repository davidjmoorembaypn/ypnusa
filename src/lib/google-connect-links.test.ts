import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : [],
  );

// The security header sends form-action 'self', and browsers apply it to redirects too. A form that
// posts to our own /connect route and is then redirected to Google is blocked without any message.
test("buttons that lead to Google sign-in pages are links, not forms", () => {
  const sources = files("src").map((path) => ({ path, text: readFileSync(path, "utf8") }));
  const forms = sources.filter(({ text }) => /<form\b[^>]*action=["'{`]+\/api\/[^"'`]*\/connect/.test(text));
  assert.deepEqual(forms.map(({ path }) => path), []);
  for (const route of ["/api/calendar/google/connect", "/api/google-profile/connect"]) {
    assert.ok(sources.some(({ text }) => text.includes(`href="${route}"`)), `no link to ${route}`);
  }
});
