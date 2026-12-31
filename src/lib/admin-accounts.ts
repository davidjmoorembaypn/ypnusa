import { normalizeEmail } from "@/lib/accounts";
import { StoreNotDurableError, readDb, writeDb, writeDbDurably } from "@/lib/db";
import { generateId } from "@/lib/id";
import { nmlsCheckedAt } from "@/lib/officer-profile";
import { PRICING_TIERS, type PricingTierId } from "@/lib/pricing";
import { isLiveSubscription } from "@/lib/subscription-live";
import type { AccountRecord, AdminAuditRecord, DbShape } from "@/lib/types";

/**
 * Owner tools for loan officer accounts (/admin/accounts): find an account, see its plan, ZIP
 * codes and leads, rename it, suspend or reactivate it, and send it a sign-in link.
 *
 * Every change is written to the admin audit log in the same save as the change itself.
 * Nothing here touches Stripe: suspending an account does not stop its billing, and the page
 * says so. Admin accounts (ADMIN_EMAILS) can't be suspended from here, so the owner can't
 * lock themselves out.
 */

export const MAX_ADMIN_AUDIT = 5000;
export const MAX_NAME_LENGTH = 120;
export const MAX_REASON_LENGTH = 300;

export interface AccountRow {
  id: string;
  email: string;
  name: string | null;
  role: AccountRecord["role"];
  createdAt: string;
  lastLoginAt: string | null;
  suspended: boolean;
  plan: string;
  planStatus: "active" | "trialing" | "none";
  zips: string[];
}

export interface AccountSubscriptionView {
  tier: string;
  status: string;
  startedAt: string;
  live: boolean;
  zips: string[];
  addon: boolean;
  monthlyPriceCents: number | null;
  /** The Stripe customer, so the owner can open it in Stripe for billing, refunds or cancelling. */
  stripeCustomerId: string | null;
}

export interface AccountDetail {
  account: AccountRow & { suspendedAt: string | null; suspendedReason: string | null; source: AccountRecord["source"] };
  /** Their loan officer profile, or null before they fill it in. checkedAt: when the owner confirmed the NMLS ID. */
  officer: { fullName: string; nmlsId: string; checkedAt: string | null } | null;
  subscriptions: AccountSubscriptionView[];
  leads: { total: number; last30Days: number };
  audit: AdminAuditRecord[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function tierName(id: PricingTierId): string {
  return PRICING_TIERS.find((tier) => tier.id === id)?.name ?? id;
}

function subscriptionsFor(db: DbShape, email: string) {
  return db.revenueSubscriptions.filter((subscription) => normalizeEmail(subscription.ownerEmail) === email);
}

function toRow(db: DbShape, account: AccountRecord, now: number): AccountRow {
  const subs = subscriptionsFor(db, account.email).filter((subscription) => isLiveSubscription(subscription, now));
  const plans = subs.filter((subscription) => !subscription.addon);
  const best = plans.find((subscription) => subscription.status === "active") ?? plans[0];
  return {
    id: account.id,
    email: account.email,
    name: account.name ?? null,
    role: account.role,
    createdAt: account.createdAt,
    lastLoginAt: account.lastLoginAt ?? null,
    suspended: Boolean(account.suspendedAt),
    plan: best ? tierName(best.tier) : "Free",
    planStatus: best ? (best.status === "trialing" ? "trialing" : "active") : "none",
    zips: [...new Set(subs.flatMap((subscription) => subscription.claimedZips))].sort(),
  };
}

/** Accounts newest first, filtered by email, name or ZIP code when a search is given. */
export function listAccounts(search = "", db: DbShape = readDb(), now = Date.now()): AccountRow[] {
  const needle = search.trim().toLowerCase();
  return [...db.accounts]
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .map((account) => toRow(db, account, now))
    .filter(
      (row) =>
        !needle ||
        row.email.includes(needle) ||
        (row.name ?? "").toLowerCase().includes(needle) ||
        row.zips.some((zip) => zip.startsWith(needle)),
    );
}

function officerFor(db: DbShape, account: AccountRecord): AccountDetail["officer"] {
  const profile = db.agentOnboarding.find((record) => record.userId === account.id)?.officerProfile;
  if (!profile?.nmlsId || !profile.fullName) return null;
  return { fullName: profile.fullName, nmlsId: profile.nmlsId, checkedAt: nmlsCheckedAt(account.nmlsCheck, profile) ?? null };
}

export function getAccountDetail(id: string, db: DbShape = readDb(), now = Date.now()): AccountDetail | null {
  const account = db.accounts.find((item) => item.id === id);
  if (!account) return null;
  const leads = db.borrowerLeads.filter((lead) => lead.assignedLoId === account.id);
  return {
    account: {
      ...toRow(db, account, now),
      suspendedAt: account.suspendedAt ?? null,
      suspendedReason: account.suspendedReason ?? null,
      source: account.source,
    },
    officer: officerFor(db, account),
    subscriptions: subscriptionsFor(db, account.email)
      .sort((a, b) => (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0))
      .map((subscription) => ({
        tier: tierName(subscription.tier),
        status: subscription.status,
        startedAt: subscription.startedAt,
        live: isLiveSubscription(subscription, now),
        zips: subscription.claimedZips,
        addon: Boolean(subscription.addon),
        monthlyPriceCents: typeof subscription.monthlyPriceCents === "number" ? subscription.monthlyPriceCents : null,
        stripeCustomerId: subscription.stripeCustomerId ?? null,
      })),
    leads: {
      total: leads.length,
      last30Days: leads.filter((lead) => now - (Date.parse(lead.createdAt) || 0) <= 30 * DAY_MS).length,
    },
    audit: db.adminAudit.filter((entry) => entry.accountId === account.id).reverse().slice(0, 50),
  };
}

export type AdminAccountResult = { ok: true; message: string } | { ok: false; message: string };

function pushAudit(db: DbShape, entry: Omit<AdminAuditRecord, "id" | "at">, at: string): string {
  const id = generateId("audit");
  db.adminAudit.push({ id, at, ...entry });
  if (db.adminAudit.length > MAX_ADMIN_AUDIT) db.adminAudit.splice(0, db.adminAudit.length - MAX_ADMIN_AUDIT);
  return id;
}

function clean(value: string, max: number): string {
  return value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * Runs one owner change and its audit entry in a single durable save. `change` returns an error
 * message to refuse, or null after changing the account in place.
 *
 * writeDbDurably leaves a change in memory when the disk write fails, so on StoreNotDurableError
 * the account and its audit entry are put back as they were before the error is passed on: a
 * failed suspend or reactivate must not change who can sign in.
 */
function changeAccount(
  id: string,
  actorEmail: string,
  action: AdminAuditRecord["action"],
  change: (account: AccountRecord) => string | null,
  detail: (account: AccountRecord) => string | undefined,
  okMessage: string,
  now: Date,
): AdminAccountResult {
  let result: AdminAccountResult = { ok: false, message: "That account doesn't exist." };
  let before: AccountRecord | null = null;
  let auditId: string | null = null;
  try {
    writeDbDurably((db) => {
      const account = db.accounts.find((item) => item.id === id);
      if (!account) return;
      const original = structuredClone(account);
      const refused = change(account);
      if (refused) {
        result = { ok: false, message: refused };
        return;
      }
      before = original;
      auditId = pushAudit(db, { actorEmail, action, accountId: account.id, accountEmail: account.email, detail: detail(account) }, now.toISOString());
      result = { ok: true, message: okMessage };
    });
  } catch (error) {
    if (error instanceof StoreNotDurableError && before) {
      const original: AccountRecord = before;
      writeDb((db) => {
        const index = db.accounts.findIndex((item) => item.id === id);
        if (index >= 0) db.accounts[index] = original;
        db.adminAudit = db.adminAudit.filter((entry) => entry.id !== auditId);
      });
    }
    throw error;
  }
  return result;
}

export function renameAccount(id: string, rawName: string, actorEmail: string, now = new Date()): AdminAccountResult {
  const name = clean(rawName, MAX_NAME_LENGTH);
  let before = "";
  return changeAccount(
    id,
    actorEmail,
    "rename",
    (account) => {
      if ((account.name ?? "") === name) return "That's already the name.";
      before = account.name ?? "";
      if (name) account.name = name;
      else delete account.name;
      return null;
    },
    () => `"${before || "(none)"}" to "${name || "(none)"}"`,
    "Name saved.",
    now,
  );
}

/**
 * The owner looked the loan officer up on NMLS Consumer Access and the name and ID match. Until then the
 * officer's page data for search engines and AI assistants leaves the ID out. `nmlsId` is the one the owner
 * saw on the page, so an ID changed in the meantime is never marked as checked.
 */
export function confirmNmlsId(id: string, nmlsId: string, actorEmail: string, now = new Date()): AdminAccountResult {
  const profile = readDb().agentOnboarding.find((record) => record.userId === id)?.officerProfile;
  if (!profile?.nmlsId || !profile.fullName) return { ok: false, message: "This account has no NMLS ID on its profile yet." };
  if (profile.nmlsId !== nmlsId) return { ok: false, message: "The NMLS ID on this profile just changed. Look up the new one first." };
  return changeAccount(
    id,
    actorEmail,
    "check_nmls_id",
    (account) => {
      account.nmlsCheck = { nmlsId: profile.nmlsId, fullName: profile.fullName, at: now.toISOString() };
      return null;
    },
    () => `NMLS ID ${profile.nmlsId}, ${profile.fullName}`,
    "Saved. Their pages now give this NMLS ID to search engines and AI assistants.",
    now,
  );
}

export function suspendAccount(id: string, rawReason: string, actorEmail: string, now = new Date()): AdminAccountResult {
  const reason = clean(rawReason, MAX_REASON_LENGTH);
  return changeAccount(
    id,
    actorEmail,
    "suspend",
    (account) => {
      if (account.role === "admin") return "Admin accounts can't be suspended here.";
      if (normalizeEmail(actorEmail) === account.email) return "You can't suspend your own account.";
      if (account.suspendedAt) return "That account is already suspended.";
      account.suspendedAt = now.toISOString();
      if (reason) account.suspendedReason = reason;
      return null;
    },
    () => reason || undefined,
    "Suspended. They're signed out and can't sign in until you reactivate them. Their Stripe billing is unchanged.",
    now,
  );
}

export function reactivateAccount(id: string, actorEmail: string, now = new Date()): AdminAccountResult {
  return changeAccount(
    id,
    actorEmail,
    "reactivate",
    (account) => {
      if (!account.suspendedAt) return "That account isn't suspended.";
      delete account.suspendedAt;
      delete account.suspendedReason;
      return null;
    },
    () => undefined,
    "Reactivated. They can sign in again.",
    now,
  );
}

/**
 * Records, before the email goes out, that the owner is sending this account a sign-in link (the
 * link itself is never stored). Throws when the record can't be saved, so no link is sent without
 * one. Returns the entry's id for markSignInLinkFailed.
 */
export function recordSignInLinkSent(id: string, actorEmail: string, now = new Date()): string | null {
  let auditId: string | null = null;
  writeDbDurably((db) => {
    const account = db.accounts.find((item) => item.id === id);
    if (!account) return;
    auditId = pushAudit(db, { actorEmail, action: "send_sign_in_link", accountId: account.id, accountEmail: account.email }, now.toISOString());
  });
  return auditId;
}

/** Notes on the audit entry that the email could not be sent. Best effort: the entry already exists. */
export function markSignInLinkFailed(auditId: string): void {
  try {
    writeDb((db) => {
      const entry = db.adminAudit.find((item) => item.id === auditId);
      if (entry) entry.detail = "email could not be sent";
    });
  } catch {
    // The entry stays as "sent"; the owner was told on screen that nothing went out.
  }
}

/**
 * True when the session belongs to a suspended account, matched by account id (the session
 * subject for email sign-in) or by email. Fails closed: when the store can't be read the answer
 * is unknown, and an unknown answer counts as suspended, so a suspended loan officer is never let
 * back in by a storage problem. Callers skip this check for admin sessions, so the owner is not
 * locked out by the same problem.
 */
export function isSuspended(identity: { sub?: string; email?: string }, db?: DbShape): boolean {
  return suspensionStatus(identity, db) !== "active";
}

/** "unknown" when the store can't be read. */
export function suspensionStatus(identity: { sub?: string; email?: string }, db?: DbShape): "active" | "suspended" | "unknown" {
  try {
    const store = db ?? readDb();
    const email = normalizeEmail(identity.email);
    const suspended = store.accounts.some(
      (account) => Boolean(account.suspendedAt) && (account.id === identity.sub || (email !== null && account.email === email)),
    );
    return suspended ? "suspended" : "active";
  } catch {
    return "unknown";
  }
}
