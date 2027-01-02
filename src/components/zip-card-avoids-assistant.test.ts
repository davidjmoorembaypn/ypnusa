import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The floating Cerebro launcher is only kept off the homepage's ZIP code card (id="claim") and
// any element marked data-cerebro-avoid (see floating-assistant-widget.tsx). TerritoryClaim and
// ZipDemandCheck are the ZIP code check card reused on /claim-territory, /pricing, /check-zip and
// every state/metro/market/compare page — none of those wrap it in id="claim", so on every one of
// those pages (all but the homepage) the launcher could land on top of the page's one primary
// action: the ZIP code input and its Check ZIP code button. Confirmed live on /claim-territory at
// phone width, where the 44x44 launcher overlapped the button by about 23x33px. These tests keep
// the data-cerebro-avoid marker on both cards' own root element, so the widget avoids them on
// every page that renders them, not only the one page that also happens to add id="claim".
function read(path: string): string {
  return readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8").replace(/\s+/g, " ");
}

test("TerritoryClaim's root card is marked data-cerebro-avoid", () => {
  const source = read("./territory-claim.tsx");
  assert.match(source, /<div\s+data-cerebro-avoid\s+className="w-full rounded-3xl border border-slate-200 bg-white p-4/);
});

test("ZipDemandCheck's root card is marked data-cerebro-avoid", () => {
  const source = read("./zip-demand-check.tsx");
  assert.match(source, /<div data-cerebro-avoid className="rounded-\[28px\] border border-slate-200 bg-white p-6/);
});

test("the floating assistant still reads data-cerebro-avoid to decide what it must not cover", () => {
  const source = read("./assistant/floating-assistant-widget.tsx");
  assert.match(source, /data-cerebro-avoid/);
});
