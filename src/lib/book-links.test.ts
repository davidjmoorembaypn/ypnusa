import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import config from "../../next.config";
import bookLinks from "@/content/book-links.json";
import {
  WP_AGENT_PAGES,
  WP_FEATURES_SUBPAGES,
  WP_LOAN_TYPE_PAGES,
  WP_MARKET_PAGES,
  WP_MLO_MARKETING_PAGES,
  WP_PLATFORM_PAGES,
  WP_RESOURCE_PAGES,
  WP_TERRITORY_PAGES,
  WP_TOP_PAGES,
  WP_VS_PAGES,
} from "@/content/wp-import";

/** Every imported page the app serves (pages folded into another are already filtered out). */
const SERVED_PAGES = [
  ...WP_TOP_PAGES,
  ...WP_MARKET_PAGES,
  ...WP_LOAN_TYPE_PAGES,
  ...WP_VS_PAGES,
  ...WP_PLATFORM_PAGES,
  ...WP_FEATURES_SUBPAGES,
  ...WP_MLO_MARKETING_PAGES,
  ...WP_TERRITORY_PAGES,
  ...WP_RESOURCE_PAGES,
  ...WP_AGENT_PAGES,
];

/**
 * The short links printed in "The AI Real Estate Advantage". A printed link cannot be fixed
 * after the fact, so every one must reach a real page in a single redirect, tagged so the
 * chapter that sent the reader shows up in analytics.
 */
type Redirect = { source: string; destination: string; permanent: boolean };

/** Every ypnus.com short link in the manuscript (checked 2026-12-06). */
const PRINTED = ["intro", "quickstart", "ch1", "ch3", "ch4", "ch5", "bonus", "conclusion", "readerbonus"];

/** next.config source pattern -> RegExp, for the pattern forms used in this repo. */
function toRegExp(source: string): RegExp {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    let m: RegExpExecArray | null;
    if (rest.startsWith("{/}?")) {
      out += "/?";
      i += 4;
    } else if ((m = /^:(\w+)\(((?:[^()\\]|\\.)*)\)/.exec(rest))) {
      out += `(?<${m[1]}>${m[2]})`;
      i += m[0].length;
    } else if ((m = /^:(\w+)[*+]/.exec(rest))) {
      out += `(?<${m[1]}>.${rest[m[0].length - 1]})`;
      i += m[0].length;
    } else if ((m = /^:(\w+)/.exec(rest))) {
      out += `(?<${m[1]}>[^/]+)`;
      i += m[0].length;
    } else {
      out += source[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      i++;
    }
  }
  return new RegExp(`^${out}$`);
}

let rules: { redirect: Redirect; pattern: RegExp }[] = [];

/** Where `path` is sent by the first matching rule (Next's order), or undefined for a page. */
function hop(path: string): Redirect | undefined {
  for (const { redirect, pattern } of rules) {
    const match = pattern.exec(path);
    if (match) {
      const destination = redirect.destination.replace(/:(\w+)[*+]?/g, (_, name: string) => match.groups?.[name] ?? "");
      return { ...redirect, destination };
    }
  }
  return undefined;
}

/** True when src/app has a page for this path (static routes only, which is all the book uses). */
function pageExists(path: string): boolean {
  const dir = join(process.cwd(), "src/app", path === "/" ? "" : path.slice(1));
  return existsSync(join(dir, "page.tsx"));
}

describe("book short links", () => {
  before(async () => {
    const all = (await config.redirects!()) as Redirect[];
    rules = all.map((redirect) => ({ redirect, pattern: toRegExp(redirect.source) }));
  });

  it("has a destination for every link printed in the book", () => {
    assert.deepEqual(Object.keys(bookLinks.links).sort(), [...PRINTED].sort());
  });

  it("sends each printed link to a real page in one temporary redirect, tagged with its chapter", () => {
    for (const slug of PRINTED) {
      for (const path of [`/book-${slug}`, `/book-${slug}/`]) {
        const first = hop(path);
        assert.ok(first, `${path} is not redirected`);
        assert.equal(first.permanent, false, `${path} must stay a 307 so its destination can change`);
        const url = new URL(first.destination, "https://ypnus.com");
        assert.equal(url.searchParams.get("utm_source"), "book", path);
        assert.equal(url.searchParams.get("utm_medium"), "print", path);
        assert.equal(url.searchParams.get("utm_campaign"), bookLinks.campaign, path);
        assert.equal(url.searchParams.get("utm_content"), slug, path);
        assert.equal(hop(url.pathname), undefined, `${path} lands on ${url.pathname}, which redirects again`);
        assert.ok(pageExists(url.pathname), `${path} lands on ${url.pathname}, which has no page`);
      }
    }
  });

  it("lands on a section that exists when the destination names one", () => {
    const sources: Record<string, string> = { "/book": "src/app/book/page.tsx", "/": "src/app/page.tsx", "/features": "src/app/features/page.tsx" };
    for (const target of [bookLinks.hub, ...Object.values(bookLinks.links)]) {
      const [path, hash] = target.split("#");
      if (!hash) continue;
      const file = sources[path];
      assert.ok(file, `${target}: add ${path} to the files this test reads`);
      assert.ok(readFileSync(join(process.cwd(), file), "utf8").includes(`id="${hash}"`), `${file} has no id="${hash}"`);
    }
  });

  it("sends a chapter link the book does not print yet to the reader tools list, not a 404", () => {
    const first = hop("/book-ch12");
    assert.ok(first);
    const url = new URL(first.destination, "https://ypnus.com");
    assert.equal(`${url.pathname}${url.hash}`, bookLinks.hub);
    assert.equal(url.searchParams.get("utm_content"), "ch12");
  });

  it("leaves the book pages themselves alone", () => {
    for (const path of ["/book", "/book/ai-real-estate-advantage", "/book/ai-lead-follow-up", "/booking", "/book-"]) {
      assert.equal(hop(path), undefined, `${path} is redirected`);
    }
  });
});

describe("imported pages' own link lists", () => {
  before(async () => {
    if (rules.length) return;
    const all = (await config.redirects!()) as Redirect[];
    rules = all.map((redirect) => ({ redirect, pattern: toRegExp(redirect.source) }));
  });

  it("never link to an address that redirects", () => {
    const stale: string[] = [];
    let checked = 0;
    for (const page of SERVED_PAGES) {
      for (const href of [...(page.related ?? []), ...(page.itemList ?? [])].map((link) => link.href)) {
        if (!href.startsWith("/")) continue;
        checked++;
        const next = hop(href.split(/[?#]/)[0]);
        if (next) stale.push(`${page.slug}: ${href} -> ${next.destination}`);
      }
    }
    assert.ok(checked > 50, `only ${checked} links were checked`);
    assert.deepEqual(stale, []);
  });
});
