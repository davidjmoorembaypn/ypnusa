import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-social-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { SOCIAL_POSTS } from "@/content/social-posts";
import { readDb, writeDb } from "./db";
import { finishMove, gameFor, MOVE_POINTS, movesFor, type MoveViewer } from "./moves";
import { finishSocialPost, parseSocialAnswers, saveSocialAnswers, saveSocialEdit, socialPlanView, socialPostDue, type SocialAnswers } from "./social-plan";

const NOW = new Date("2026-12-23T19:00:00Z"); // 11 AM Pacific on a Wednesday
const DAY = 86_400_000;
const ZONE = "America/Los_Angeles";
/** A free account: a saved profile and no loan officer record. */
const free: MoveViewer = { sub: "acct_free", email: "sam@freelo.co", role: "mlo", status: "none" };
const paid: MoveViewer = { ...free, status: "active" };
const answers: SocialAnswers = { apps: ["facebook", "instagram"], audience: "self_employed", onCamera: true };

beforeEach(() => {
  writeDb((db) => {
    db.officerSocialPlans = [];
    db.officerProgress = [];
    db.agentOnboarding = [{ userId: free.sub, officerProfile: { fullName: "Sam Ortiz", nmlsId: "445566", phone: "5595550100" } } as unknown as (typeof db.agentOnboarding)[number]];
  });
});

const start = (viewer = paid, over: Partial<SocialAnswers> = {}) => {
  const result = saveSocialAnswers(viewer, { ...answers, ...over }, NOW);
  assert.ok(result.ok);
  return result.view;
};

describe("social media plan", () => {
  it("gives a free account with no loan officer record week one, and never sends the rest", () => {
    assert.ok(!readDb().loanOfficers.some((officer) => officer.email === free.email));
    const view = start(free);
    assert.equal(view.posts.length, 12);
    assert.deepEqual(view.posts.slice(0, 3).map((post) => post.status), ["open", "open", "open"]);
    for (const post of view.posts.slice(3)) assert.deepEqual([post.status, post.detail], ["locked", undefined]);
    assert.match(view.posts[0].detail!.versions[0].disclosures, /Sam Ortiz, NMLS #445566\nEqual Housing Opportunity/);
    const late = view.posts[5].key;
    for (const result of [finishSocialPost(free, late, "posted", NOW), saveSocialEdit(free, { key: late, app: "facebook", text: "Hello", ownWords: true }, NOW)]) {
      assert.ok(!result.ok && result.code === "LOCKED");
    }
  });

  it("counts a trial and an admin as paid, and a failed payment as free", () => {
    start();
    assert.equal(socialPlanView({ ...free, status: "trialing" }).lockedCount, 0);
    assert.equal(socialPlanView({ ...free, role: "admin" }).lockedCount, 0);
    assert.equal(socialPlanView({ ...free, status: "past_due" }).lockedCount, 9);
  });

  it("puts posts for the chosen audience first and shows a script only on camera", () => {
    assert.equal(start().posts[0].title, "Self-employed? Separate your accounts");
    assert.ok(socialPlanView(paid).posts[0].detail!.script);
    assert.equal(start(paid, { audience: "owners", onCamera: false }).posts[0].title, "Start a refinance with why");
    assert.equal(socialPlanView(paid).posts[0].detail!.script, undefined);
  });

  it("uses every post once in three plans, then starts again with new keys", () => {
    let view = start();
    const seen: string[] = [];
    for (let i = 0; i < 36; i += 1) {
      seen.push(view.nextKey!);
      const result = finishSocialPost(paid, view.nextKey!, i % 2 ? "posted" : "skipped", new Date(NOW.getTime() + i * DAY));
      assert.ok(result.ok);
      view = result.view;
      assert.equal(view.planNumber, Math.floor((i + 1) / 12) + 1);
    }
    assert.deepEqual(new Set(seen.map((key) => key.slice(2))), new Set(SOCIAL_POSTS.map((post) => post.id)));
    assert.equal(view.repeating, true);
    assert.ok(view.posts.every((post) => post.status === "open" && !seen.includes(post.key)));
  });

  it("keeps finished and edited posts when the answers change", () => {
    const view = start();
    const [first, second] = view.posts;
    assert.ok(finishSocialPost(paid, first.key, "posted", NOW).ok);
    assert.ok(saveSocialEdit(paid, { key: second.key, app: "facebook", text: "My own words.", ownWords: true }, NOW).ok);
    const changed = start(paid, { audience: "agents" });
    assert.deepEqual(changed.posts.slice(0, 2).map((post) => post.key), [first.key, second.key]);
    assert.equal(changed.posts[0].status, "posted");
    assert.equal(changed.posts[1].detail!.versions[0].text, "My own words.");
    assert.equal(new Set(changed.posts.map((post) => post.key)).size, 12);
  });

  it("shows a free account the same three posts however often it changes its answers", () => {
    const three = (audience: SocialAnswers["audience"]) => start(free, { audience }).posts.filter((post) => post.detail).map((post) => post.key);
    const first = three("first_time");
    assert.equal(first.length, 3);
    for (const audience of ["owners", "agents", "self_employed", "everyone"] as const) assert.deepEqual(three(audience), first);
  });

  it("refuses an edit with a rate, a made-up NMLS number or a fair housing problem, and says why", () => {
    const key = start().posts[0].key;
    const before = socialPlanView(paid).posts[0].detail!.versions[0].text;
    for (const text of ["Rates at 5.9% today", "Call me, NMLS #999999", "Perfect for young couples", "Guaranteed approval"]) {
      const result = saveSocialEdit(paid, { key, app: "facebook", text, ownWords: true }, NOW);
      assert.ok(!result.ok && result.code === "NEEDS_CHANGES" && result.problems!.length > 0, text);
    }
    assert.equal(socialPlanView(paid).posts[0].detail!.versions[0].text, before);
  });

  it("lets the officer state their own years, but not the chat", () => {
    const key = start().posts[2].key;
    const text = "I have 12 years in the business.";
    assert.ok(saveSocialEdit(paid, { key, app: "facebook", text, ownWords: true }, NOW).ok);
    assert.ok(!saveSocialEdit(paid, { key, app: "facebook", text, ownWords: false }, NOW).ok);
  });

  it("marks a post with blanks until they are filled in, and puts Cerebro's wording back", () => {
    const story = start().posts[2];
    assert.equal(story.detail!.versions[0].hasBlanks, true);
    const saved = saveSocialEdit(paid, { key: story.key, app: "facebook", text: "Hi, I'm Sam.", ownWords: true }, NOW);
    assert.ok(saved.ok);
    assert.deepEqual([saved.view.posts[2].detail!.versions[0].hasBlanks, saved.view.posts[2].detail!.versions[1].hasBlanks], [false, true]);
    const reset = saveSocialEdit(paid, { key: story.key, app: "facebook", text: " ", ownWords: true }, NOW);
    assert.ok(reset.ok && reset.view.posts[2].detail!.versions[0].edited === false);
  });

  it("needs a profile, and answers from the list", () => {
    assert.ok(!saveSocialAnswers({ ...paid, sub: "acct_new" }, answers, NOW).ok);
    assert.equal(parseSocialAnswers({ apps: ["myspace"], audience: "owners", onCamera: true }), null);
    assert.equal(parseSocialAnswers({ apps: ["facebook"], audience: "young couples", onCamera: true }), null);
    assert.equal(parseSocialAnswers({ apps: ["facebook"], audience: "owners" }), null);
    assert.deepEqual(parseSocialAnswers({ apps: ["linkedin", "facebook"], audience: "owners", onCamera: false }), { apps: ["facebook", "linkedin"], audience: "owners", onCamera: false });
  });
});

describe("social media on Today", () => {
  const social = (viewer: MoveViewer, now = NOW) => movesFor(viewer, now).moves.filter((move) => move.key.startsWith("social:"));

  it("asks for the profile before social media, and comes right after it for a free account", () => {
    assert.deepEqual(social({ ...free, sub: "acct_new" }), []);
    assert.equal(movesFor(free, NOW).moves[0].key, "social:setup");
    assert.notEqual(movesFor(paid, NOW).moves[0].key, "social:setup");
  });

  it("stops asking for good after Not for me, and that can't be used on another move", () => {
    assert.equal(finishMove(free, "setup:zip", "not_for_me", NOW).ok, false);
    gameFor(free, NOW); // pays for the profile they already saved
    const result = finishMove(free, "social:setup", "not_for_me", NOW);
    assert.ok(result.ok && result.state.pay.gained === 0);
    assert.deepEqual(social(free, new Date(NOW.getTime() + 60 * DAY)), []);
    start(free);
    assert.equal(social(free).length, 1, "back once they set a plan up themselves");
  });

  it("offers one post a day and three a week, and pays the same for posting and skipping, once", () => {
    start(paid);
    assert.ok(gameFor(paid, NOW).pay.progress.points >= MOVE_POINTS.setup);
    const monday = new Date("2026-12-28T19:00:00Z");
    for (const [index, how] of (["posted", "skipped", "posted"] as const).entries()) {
      const now = new Date(monday.getTime() + index * DAY);
      const due = socialPostDue(paid, now, ZONE)!;
      assert.equal(social(paid, now)[0].key, `social:${due.key}`);
      assert.ok(finishSocialPost(paid, due.key, how, now).ok);
      assert.equal(gameFor(paid, now).pay.gained, MOVE_POINTS.post);
      assert.ok(finishSocialPost(paid, due.key, "posted", now).ok);
      assert.equal(gameFor(paid, now).pay.gained, 0, "a second tap pays nothing");
      assert.deepEqual(social(paid, now), [], "nothing more today");
    }
    assert.deepEqual(social(paid, new Date(monday.getTime() + 3 * DAY)), [], "three this week");
    assert.equal(social(paid, new Date(monday.getTime() + 7 * DAY)).length, 1, "back next week");
  });

  it("pays for one post when someone taps through a whole plan in one sitting", () => {
    let view = start(paid);
    gameFor(paid, NOW);
    const before = gameFor(paid, NOW).pay.progress.points;
    for (let i = 0; i < 15; i += 1) {
      const result = finishSocialPost(paid, view.nextKey!, "skipped", new Date(NOW.getTime() + i * 1000));
      assert.ok(result.ok);
      view = result.view;
      gameFor(paid, new Date(NOW.getTime() + i * 1000));
    }
    assert.equal(gameFor(paid, new Date(NOW.getTime() + 60_000)).pay.progress.points - before, MOVE_POINTS.post);
  });

  it("has nothing left to ask a free account after week one", () => {
    const view = start(free);
    view.posts.slice(0, 3).forEach((post) => assert.ok(finishSocialPost(free, post.key, "posted", NOW).ok));
    assert.deepEqual(social(free, new Date(NOW.getTime() + 14 * DAY)), []);
  });
});
