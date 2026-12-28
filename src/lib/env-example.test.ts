import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

/** Set by the runtime, the build or the host, never by a person filling in the file. */
const AUTOMATIC = new Set(["NODE_ENV", "NEXT_RUNTIME", "NEXT_PHASE", "PORT", "APP_COMMIT", "APP_BUILT_AT", "RENDER_GIT_COMMIT", "AWS_DEFAULT_REGION"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const example = readFileSync(".env.example", "utf8").split(/\r?\n/);

describe(".env.example", () => {
  it("lists every setting the code reads", () => {
    const listed = new Set(example.flatMap((line) => /^#? ?([A-Z][A-Z0-9_]+)=/.exec(line)?.[1] ?? []));
    const missing = new Set<string>();
    for (const file of [...sourceFiles("src"), "next.config.ts"]) {
      for (const match of readFileSync(file, "utf8").matchAll(/\b(?:process\.env|env)\.([A-Z][A-Z0-9_]{2,})\b/g)) {
        if (!listed.has(match[1]) && !AUTOMATIC.has(match[1])) missing.add(match[1]);
      }
    }
    assert.deepEqual([...missing].sort(), []);
  });

  it("holds names only, never a value", () => {
    assert.deepEqual(example.filter((line) => /^[A-Z][A-Z0-9_]+=\s*\S/.test(line)).map((line) => line.split("=")[0]), []);
  });
});
