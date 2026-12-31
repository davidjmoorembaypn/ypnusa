#!/usr/bin/env node
// Bundles the ZIP code card (src/lib/mcp/zip-card) into one self-contained HTML page and saves it as
// src/lib/mcp/zip-card/html.generated.ts, which the MCP server sends to chat apps.
//
//   npm run build:zip-card
//
// The result is committed, so the site's own build, tests and server need nothing extra.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CARD = path.join(ROOT, "src/lib/mcp/zip-card");
export const GENERATED_FILE = path.join(CARD, "html.generated.ts");

export async function buildZipCardModule() {
  const bundled = await build({
    absWorkingDir: ROOT,
    entryPoints: [path.join(CARD, "card.ts")],
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2020",
    charset: "ascii",
    legalComments: "none",
    write: false,
  });
  const css = (await build({ entryPoints: [path.join(CARD, "card.css")], minify: true, write: false })).outputFiles[0].text.trim();
  // "</script" inside a string would end the page's script tag early.
  const js = bundled.outputFiles[0].text.trim().replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "\\x3C!--");
  const page = (await readFile(path.join(CARD, "card.html"), "utf8")).replace(/\r\n/g, "\n");
  const html = page.replace("/*CARD_CSS*/", () => css).replace("/*CARD_JS*/", () => js);
  return `// Made by scripts/build-zip-card.mjs. Do not edit: change the files beside it and run "npm run build:zip-card".\nexport const ZIP_CARD_HTML: string = ${JSON.stringify(html)};\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = await buildZipCardModule();
  await writeFile(GENERATED_FILE, source);
  console.log(`build-zip-card: wrote ${path.relative(ROOT, GENERATED_FILE)} (${Math.round(source.length / 1024)} KB)`);
}
