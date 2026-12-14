import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

/**
 * The Content-Security-Policy in next.config.ts once left out two origins the analytics
 * tags fetch at run time, so the browser dropped every Clarity recording and GA4 hit for
 * nine days with no error anywhere but the visitor's console. This reads the policy text
 * so removing either origin fails here instead.
 */
const config = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");

function directive(name: string): string {
  const line = config.split("\n").find((l) => l.trim().startsWith(`"${name} `));
  assert.ok(line, `${name} directive not found in next.config.ts`);
  return line;
}

describe("CSP allows what the analytics tags fetch", () => {
  it("lets the Clarity tag load its recorder script", () => {
    assert.match(directive("script-src"), /https:\/\/scripts\.clarity\.ms/);
  });

  it("lets Clarity send its pixel", () => {
    assert.match(directive("img-src"), /https:\/\/\*\.clarity\.ms/);
  });

  it("lets gtag send GA4 hits to analytics.google.com", () => {
    assert.match(directive("connect-src"), /https:\/\/analytics\.google\.com/);
  });
});
