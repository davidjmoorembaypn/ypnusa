import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { DISALLOWED_PATHS } from "../app/robots";
import sitemap from "../app/sitemap";

function files(dir: string, name: RegExp): string[] {
  return fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((file) => name.test(file)).map((file) => path.join(dir, file));
}
const read = (file: string) => fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");

/** Each function body, from its header up to the next top-level closing brace. */
function body(source: string, start: number): string {
  return source.slice(start, source.indexOf("\n}\n", start));
}

/** The admin check comes before any other awaited work or data read. Only the address's own parameters may be read first. */
function checksFirst(code: string): boolean {
  const gate = code.indexOf("await requireAdminSession(");
  const earlier = code.slice(0, gate).replace(/await (params|searchParams)\b/g, "");
  return gate > 0 && !/\bawait\b|readDb\(|writeDb/.test(earlier);
}

describe("the owner panel is locked on the server", () => {
  const pages = files("src/app/admin", /(page|layout)\.tsx$/);
  const routes = files("src/app/api/admin", /route\.ts$/);

  it("finds the pages and routes it is meant to check", () => {
    assert.ok(pages.length >= 13, String(pages.length));
    assert.ok(routes.length >= 2, String(routes.length));
  });

  it("checks for an admin first on every page and the layout", () => {
    for (const file of pages) {
      const source = read(file);
      const main = body(source, source.indexOf("export default async function"));
      assert.ok(source.includes("export default async function"), file);
      assert.ok(checksFirst(main), file);
    }
  });

  it("checks for an admin first in every server action", () => {
    let actions = 0;
    for (const file of files("src/app/admin", /\.tsx?$/)) {
      const source = read(file);
      assert.doesNotMatch(source, /^["']use server["']/, `${file}: keep actions inline so each one is checked here`);
      for (const match of source.matchAll(/^\s*["']use server["'];$/gm)) {
        actions += 1;
        assert.ok(checksFirst(body(source, match.index)), `${file} at ${match.index}`);
      }
    }
    assert.ok(actions >= 13, String(actions));
  });

  it("checks for an admin in every /api/admin route handler", () => {
    for (const file of routes) {
      const source = read(file);
      for (const match of source.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\b/g)) {
        assert.match(body(source, match.index), /await requireAdminSessionOrSecret\(/, `${file} ${match[1]}`);
      }
    }
  });

  it("stays out of search", () => {
    assert.ok(DISALLOWED_PATHS.some((item) => "/admin".startsWith(item) && "/admin/zips".startsWith(item)));
    assert.equal(sitemap().some((entry) => /\/admin(\/|$)/.test(entry.url)), false);
    assert.match(read("src/app/admin/layout.tsx"), /robots: \{ index: false, follow: false \}/);
  });
});
