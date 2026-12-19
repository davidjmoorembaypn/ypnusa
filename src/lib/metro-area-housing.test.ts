import assert from "node:assert/strict";
import { test } from "node:test";
import { METRO_AREAS, getMetroArea } from "@/content/metro-areas";
import { zipMarket } from "@/lib/zip-market";
import { metroAreaHousing, nearestMetroAreas } from "./metro-area-housing";

test("housing figures are the Census value of a real ZIP code inside the metro's named cities", () => {
  for (const m of METRO_AREAS) {
    const h = metroAreaHousing(m);
    if (!h) continue;
    for (const z of [h.lowest, h.middle, h.highest]) {
      assert.equal(z.homeValue, zipMarket(z.zip)?.medianHomeValue, `${m.slug} ${z.zip}`);
      assert.ok(m.states.includes(z.state) && m.places.some((p) => p.toLowerCase() === z.city.toLowerCase()), `${m.slug} ${z.city}`);
    }
    assert.ok(h.lowest.homeValue <= h.middle.homeValue && h.middle.homeValue <= h.highest.homeValue, m.slug);
  }
});

test("most metros have housing figures", () => {
  assert.ok(METRO_AREAS.filter((m) => metroAreaHousing(m)).length >= 90);
});

test("every metro links to four different neighbors, closest first, never itself", () => {
  for (const m of METRO_AREAS) {
    const near = nearestMetroAreas(m);
    assert.equal(near.length, 4, m.slug);
    assert.equal(new Set(near.map((n) => n.metro.slug)).size, 4, m.slug);
    assert.ok(!near.some((n) => n.metro.slug === m.slug), m.slug);
    for (let i = 1; i < near.length; i += 1) assert.ok(near[i].miles >= near[i - 1].miles, m.slug);
  }
  assert.ok(nearestMetroAreas(getMetroArea("dallas-tx")!).some((n) => n.metro.slug === "fort-worth-tx"));
});
