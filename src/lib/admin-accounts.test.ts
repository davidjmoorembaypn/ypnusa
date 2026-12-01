import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, describe, it } from "node:test";
import type { AccountRecord, RevenueSubscriptionRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-admin-accounts-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

const NOW = Date.parse("2026-12-01T12:00:00Z");
const iso = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();

function account(id: string, email: string, extra: Partial<AccountRecord> = {}): AccountRecord {
  return { id, email, role: "mlo", createdAt: iso(10), source: "email_signup", ...extra };
}

function plan(id: string, ownerEmail: string, extra: Partial<RevenueSubscriptionRecord> = {}): RevenueSubscriptionRecord {
  return {
    id,
    createdAt: iso(5),
    startedAt: iso(5),
    tier: "pro",
    status: "active",
    source: "stripe_webhook",
    ownerEmail,
    stripeCustomerId: `cus_${id}`,
    claimedZips: [],
    ...extra,
  };
}

describe("owner account tools", async () => {
  const { readDb, writeDb } = await import("./db");
  const tools = await import("./admin-accounts");

  before(() => {
    writeDb((db) => {
      db.accounts = [
        account("acct_a", "ana@example.com", { name: "Ana Lopez", createdAt: iso(2) }),
        account("acct_b", "ben@example.com", { createdAt: iso(20) }),
        account("acct_admin", "owner@example.com", { role: "admin", createdAt: iso(30) }),
      ];
      db.revenueSubscriptions = [
        plan("s1", "ana@example.com", { claimedZips: ["93618"], monthlyPriceCents: 9900 }),
        plan("s2", "BEN@example.com", { status: "trialing" }),
        plan("s3", "ben@example.com", { status: "cancelled", claimedZips: ["93720"] }),
      ];
      db.borrowerLeads = [
        { id: "l1", createdAt: iso(3), assignedLoId: "acct_a" },
        { id: "l2", createdAt: iso(40), assignedLoId: "acct_a" },
        { id: "l3", createdAt: iso(1), assignedLoId: "acct_b" },
      ] as unknown as typeof db.borrowerLeads;
      db.adminAudit = [];
    });
  });

  it("lists accounts newest first with plan and live ZIP codes, and searches by email, name or ZIP code", async () => {
    const rows = tools.listAccounts("", readDb(), NOW);
    assert.deepEqual(rows.map((row) => row.email), ["ana@example.com", "ben@example.com", "owner@example.com"]);
    const { PRICING_TIERS } = await import("./pricing");
    assert.equal(rows[0].plan, PRICING_TIERS.find((tier) => tier.id === "pro")?.name);
    assert.deepEqual(rows[0].zips, ["93618"]);
    assert.equal(rows[1].planStatus, "trialing");
    assert.deepEqual(rows[1].zips, [], "a cancelled plan's ZIP code is not shown as held");
    assert.deepEqual(tools.listAccounts("lopez", readDb(), NOW).map((row) => row.id), ["acct_a"]);
    assert.deepEqual(tools.listAccounts("936", readDb(), NOW).map((row) => row.id), ["acct_a"]);
    assert.deepEqual(tools.listAccounts("BEN@", readDb(), NOW).map((row) => row.id), ["acct_b"]);
  });

  it("shows one account's plans, leads and history", () => {
    const detail = tools.getAccountDetail("acct_a", readDb(), NOW);
    assert.ok(detail);
    assert.equal(detail.subscriptions.length, 1);
    assert.equal(detail.subscriptions[0].stripeCustomerId, "cus_s1");
    assert.deepEqual(detail.leads, { total: 2, last30Days: 1 });
    assert.equal(tools.getAccountDetail("nope", readDb(), NOW), null);
  });

  it("renames, writing who did it to the audit log in the same save", () => {
    const result = tools.renameAccount("acct_b", "  Ben  <b>Ortiz</b> ", "owner@example.com", new Date(NOW));
    assert.equal(result.ok, true);
    const stored = readDb().accounts.find((item) => item.id === "acct_b");
    assert.equal(stored?.name, "Ben bOrtiz/b", "markup characters are dropped");
    const entry = readDb().adminAudit.at(-1);
    assert.equal(entry?.action, "rename");
    assert.equal(entry?.actorEmail, "owner@example.com");
    assert.equal(entry?.accountId, "acct_b");
  });

  it("suspends and reactivates, and a suspended account's sessions stop working", () => {
    assert.equal(tools.isSuspended({ sub: "acct_b", email: "ben@example.com" }), false);
    const suspended = tools.suspendAccount("acct_b", "Chargeback", "owner@example.com", new Date(NOW));
    assert.equal(suspended.ok, true);
    assert.equal(tools.isSuspended({ sub: "acct_b" }), true);
    assert.equal(tools.isSuspended({ email: "BEN@example.com" }), true);
    assert.equal(tools.isSuspended({ sub: "acct_a", email: "ana@example.com" }), false);
    assert.equal(tools.suspendAccount("acct_b", "", "owner@example.com").ok, false, "already suspended");
    const back = tools.reactivateAccount("acct_b", "owner@example.com", new Date(NOW));
    assert.equal(back.ok, true);
    assert.equal(tools.isSuspended({ sub: "acct_b" }), false);
    assert.equal(tools.reactivateAccount("acct_b", "owner@example.com").ok, false, "not suspended");
    const actions = readDb().adminAudit.filter((entry) => entry.accountId === "acct_b").map((entry) => entry.action);
    assert.deepEqual(actions, ["rename", "suspend", "reactivate"]);
  });

  it("treats an unreadable store as suspended, so a storage problem never lets a suspended officer back in", () => {
    const broken = {
      get accounts(): never {
        throw new Error("store unavailable");
      },
    } as unknown as Parameters<typeof tools.isSuspended>[1];
    assert.equal(tools.suspensionStatus({ sub: "acct_a" }, broken), "unknown");
    assert.equal(tools.isSuspended({ sub: "acct_a" }, broken), true);
  });

  it("marks a sign-in link whose email failed", () => {
    const auditId = tools.recordSignInLinkSent("acct_a", "owner@example.com", new Date(NOW));
    assert.ok(auditId);
    tools.markSignInLinkFailed(auditId);
    assert.equal(readDb().adminAudit.find((entry) => entry.id === auditId)?.detail, "email could not be sent");
  });

  it("never suspends an admin or the owner's own account", () => {
    assert.equal(tools.suspendAccount("acct_admin", "", "someone@example.com").ok, false);
    assert.equal(tools.suspendAccount("acct_a", "", "ANA@example.com").ok, false);
    assert.equal(tools.isSuspended({ sub: "acct_admin" }), false);
  });

  it("refuses unknown accounts and records sent sign-in links without the link", () => {
    assert.equal(tools.renameAccount("nope", "x", "owner@example.com").ok, false);
    tools.recordSignInLinkSent("acct_a", "owner@example.com", new Date(NOW));
    const entry = readDb().adminAudit.at(-1);
    assert.equal(entry?.action, "send_sign_in_link");
    assert.equal(entry?.detail, undefined);
  });
});
