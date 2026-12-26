import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypnus-reply-mode-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

import { upsertAccount } from "./accounts";
import { draftOnboardingRecord } from "./agent-onboarding";
import { replyModeFor } from "./cerebro-dispatch";
import { ensureOfficerForAccount, setOfficerReplyMode } from "./crm";
import { readDb, saveAgentOnboarding } from "./db";

const officer = (id: string) => readDb().loanOfficers.find((entry) => entry.id === id)!;

it("an officer who picks \"Ask me first\" in setup gets it, and changing back works", () => {
  const account = upsertAccount({ email: "ask@example.com", source: "email_signup" });
  ensureOfficerForAccount(account);
  assert.equal(replyModeFor(officer(account.id)), "live");
  setOfficerReplyMode(account.id, "approve");
  assert.equal(replyModeFor(officer(account.id)), "approve");
  ensureOfficerForAccount(account);
  assert.equal(replyModeFor(officer(account.id)), "approve", "a refresh of the officer record keeps the choice");
  setOfficerReplyMode(account.id, "live");
  assert.equal(replyModeFor(officer(account.id)), "live");
});

it("a choice made before they had a plan is there when the plan starts, and never overrides a later one", () => {
  const account = upsertAccount({ email: "early@example.com", source: "email_signup" });
  setOfficerReplyMode(account.id, "approve"); // no officer record yet: nothing to change, no error
  saveAgentOnboarding({ ...draftOnboardingRecord(account.id, account.email), replyMode: "approve" });
  ensureOfficerForAccount(account);
  assert.equal(replyModeFor(officer(account.id)), "approve");
  setOfficerReplyMode(account.id, "live"); // e.g. they told Cerebro in the chat
  ensureOfficerForAccount(account);
  assert.equal(replyModeFor(officer(account.id)), "live");
});

it("no signed-in loan officer page uses the old dark background", () => {
  const root = path.join(__dirname, "..");
  const dark: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".tsx") && /bg-\[#0(9081b|d0b26)\]/.test(fs.readFileSync(full, "utf8"))) dark.push(path.relative(root, full));
    }
  };
  for (const dir of ["app/dashboard", "app/portal", "app/onboarding", "app/billing", "app/account", "components/portal", "components/growth"]) walk(path.join(root, dir));
  assert.deepEqual(dark, []);
});
