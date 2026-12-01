import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  HERO_PHONE_MAX_WIDTH,
  HERO_PHONE_VIDEO_URL,
  isConstrainedConnection,
  HERO_PHONE_POSTER_URL,
  HERO_POSTER_SRCSET,
  HERO_POSTER_URL,
  pickHeroVideoSource,
} from "./hero-video";

const onDisk = (url: string) => existsSync(path.join(process.cwd(), "public", url));

describe("hero video renditions", () => {
  it("gives phones the portrait loop, tablets the 720p file and desktops the 1080p file", () => {
    assert.equal(pickHeroVideoSource(390).label, "phone");
    assert.equal(pickHeroVideoSource(640).url, HERO_PHONE_VIDEO_URL);
    assert.equal(pickHeroVideoSource(820)?.label, "tablet");
    assert.equal(pickHeroVideoSource(1280)?.label, "tablet");
    assert.equal(pickHeroVideoSource(1440)?.label, "desktop");
  });

  it("serves every video rendition from this app, and each exists on disk", () => {
    for (const width of [390, 820, 1440]) {
      const url = pickHeroVideoSource(width)?.url ?? "";
      assert.ok(url.startsWith("/assets/hero/"), url);
      assert.ok(onDisk(url), `${url} is missing from public/`);
    }
  });

  it("serves the poster from this app, and every rendition exists on disk", () => {
    assert.ok(HERO_POSTER_URL.startsWith("/assets/hero/"));
    const urls = [HERO_POSTER_URL, ...HERO_POSTER_SRCSET.split(", ").map((c) => c.split(" ")[0])];
    for (const url of urls) assert.ok(onDisk(url), `${url} is missing from public/`);
  });

  it("has a phone poster on disk, and the phone loop starts exactly at the phone breakpoint", () => {
    assert.ok(onDisk(HERO_PHONE_POSTER_URL), `${HERO_PHONE_POSTER_URL} is missing from public/`);
    assert.equal(pickHeroVideoSource(HERO_PHONE_MAX_WIDTH).label, "phone");
    assert.equal(pickHeroVideoSource(HERO_PHONE_MAX_WIDTH + 1).label, "tablet");
  });

  it("keeps the poster on Data Saver and slow connections", () => {
    assert.equal(isConstrainedConnection(undefined), false);
    assert.equal(isConstrainedConnection({ effectiveType: "4g" }), false);
    assert.equal(isConstrainedConnection({ effectiveType: "3g" }), true);
    assert.equal(isConstrainedConnection({ effectiveType: "slow-2g" }), true);
    assert.equal(isConstrainedConnection({ saveData: true, effectiveType: "4g" }), true);
  });
});
