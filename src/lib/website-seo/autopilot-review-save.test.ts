import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-autopilot-save-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { readLastWebsiteCheck, saveAutopilotReview, saveWebsiteCheck } from "./officer";
import { analyzeWebsite } from "./analyze";

const html = "<!doctype html><html><head><title>Home</title></head><body><h1>Welcome</h1></body></html>";
const reportFor = (url: string) => analyzeWebsite({ requestedUrl: url, finalUrl: url, status: 200, headers: {}, html, pageSpeed: null });

describe("saving a Website Autopilot review", () => {
  it("saves onto the check for the same page, and never onto a newer check of another page", () => {
    saveWebsiteCheck("acct_a", { url: "https://a.example/", report: reportFor("https://a.example/") });
    assert.equal(saveAutopilotReview("acct_a", { url: "https://a.example/" }), true);
    assert.ok(readLastWebsiteCheck("acct_a")?.autopilotReview);
    saveWebsiteCheck("acct_a", { url: "https://b.example/", report: reportFor("https://b.example/") });
    assert.equal(saveAutopilotReview("acct_a", { url: "https://a.example/" }), false, "a slow review of page A doesn't land on B's check");
    assert.equal(readLastWebsiteCheck("acct_a")?.autopilotReview, undefined);
  });
});
