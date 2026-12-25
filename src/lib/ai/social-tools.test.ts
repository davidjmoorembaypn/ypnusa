import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-social-tools-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { writeDb } from "@/lib/db";
import { executeMloTool, MLO_TOOL_NAMES, MLO_TOOLS } from "./cerebro-tools";
import type { AiToolCall } from "./provider";
import { SOCIAL_TOOL_NAMES } from "./social-tools";

const profile = (userId: string) => ({ userId, officerProfile: { fullName: "Sam Ortiz", nmlsId: "445566", phone: "5595550100" } });
const run = async (toolName: string, input: Record<string, unknown>, ctx: { userId?: string; paidPlan?: boolean } = { userId: "acct_free" }) =>
  JSON.parse(await executeMloTool({ toolName, input } as unknown as AiToolCall, ctx));

beforeEach(() => {
  writeDb((db) => {
    db.officerSocialPlans = [];
    db.agentOnboarding = [profile("acct_free"), profile("acct_other")] as unknown as typeof db.agentOnboarding;
  });
});

const answers = { apps: ["facebook"], audience: "first_time", onCamera: true };

describe("social media coach in the chat", () => {
  it("is on Cerebro's tool list", () => {
    for (const name of SOCIAL_TOOL_NAMES) {
      assert.ok(MLO_TOOL_NAMES.has(name), name);
      assert.ok(MLO_TOOLS.some((tool) => tool.name === name), name);
    }
  });

  it("asks the three questions, then gives the next post in full", async () => {
    assert.equal((await run("my_social_plan", {})).started, false);
    assert.equal((await run("set_social_plan", { apps: ["facebook"] })).error, "missing_answers");
    const plan = await run("set_social_plan", answers);
    assert.equal(plan.post.title, "Talk first, tour second");
    assert.match(plan.post.wording[0].linesAddedAtTheEnd, /NMLS #445566/);
    assert.ok(plan.post.videoScript);
  });

  it("saves agreed wording, refuses a rate, and keeps each officer's plan separate", async () => {
    const { post } = await run("set_social_plan", answers);
    const save = (text: string, ctx?: { userId: string }) => run("update_social_post", { postKey: post.key, action: "save_wording", app: "facebook", text }, ctx);
    assert.equal((await save("Thinking about a home? Talk to me first.")).post.wording[0].text, "Thinking about a home? Talk to me first.");
    const refused = await save("Rates at 5.9% today");
    assert.equal(refused.error, "needs_changes");
    assert.ok(refused.problems.length > 0);
    assert.equal((await save("Hi", { userId: "acct_other" })).error, "not_found");
    assert.equal((await run("my_social_plan", {}, {})).error, "not_signed_in");
  });

  it("keeps the rest of the plan for paid accounts and never leaks its wording", async () => {
    const plan = await run("set_social_plan", answers);
    const late = plan.allPosts[4].key;
    assert.equal((await run("my_social_plan", { postKey: late })).error, "upgrade_required");
    assert.equal((await run("update_social_post", { postKey: late, action: "posted" })).error, "upgrade_required");
    assert.ok((await run("my_social_plan", { postKey: late }, { userId: "acct_free", paidPlan: true })).post);
    for (const post of plan.allPosts.slice(0, 3)) await run("update_social_post", { postKey: post.key, action: "posted" });
    const done = await run("my_social_plan", {});
    assert.deepEqual([done.post, done.freeWeekDone], [null, true]);
  });
});
