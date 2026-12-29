import { createHash, randomBytes } from "node:crypto";
import { isEncryptedValue } from "./crypto/pii";
import type { ConsentChainState, ConsentRecord, DbShape } from "./types";

/**
 * The tamper-evident chain behind the consent ledger. Every new consent entry is numbered and
 * carries a fingerprint of itself plus the fingerprint of the entry before it, so changing,
 * removing or reordering an old entry breaks the chain from that point and the check says where.
 *
 * What it does and doesn't do:
 * - It shows that something changed. It does not stop someone with full control of the server from
 *   rewriting the whole chain; comparing with the head fingerprint printed on an earlier export
 *   does show that. So it is "tamper-evident", never "immutable".
 * - The wording and the IP address are covered by a separate salted fingerprint. A privacy erase
 *   can then delete them (and the salt) without breaking the chain, and the check reports the entry
 *   as erased, not as changed.
 * - Entries from before the chain existed have no number. They are reported as "not recorded".
 */

type Vault = Pick<DbShape, "consents" | "consentChain">;

const START = "0".repeat(64);

export function emptyConsentChain(): ConsentChainState {
  return { seq: 0, hash: START, erased: [] };
}

function sha256(parts: readonly unknown[]): string {
  // JSON keeps the parts apart, so moving a character from one field to the next changes the result.
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function detailHashOf(record: ConsentRecord, salt: string): string {
  return sha256([salt, record.textShown ?? null, record.ipAddress ?? null]);
}

function hashOf(record: ConsentRecord, seq: number, prevHash: string, detailHash: string): string {
  return sha256([
    prevHash, seq, record.id, record.borrowerLeadId, record.channel, record.granted, record.source,
    record.textVersion ?? null, record.capturedOn ?? null, record.zip ?? null, record.at, record.precedenceAt ?? null, detailHash,
  ]);
}

/** Adds an entry to the ledger as the next link of the chain. The only way entries are added. For use inside writeDb(). */
export function appendToVault(db: Vault, record: ConsentRecord): void {
  const chain = db.consentChain;
  const seq = chain.seq + 1;
  const salt = randomBytes(16).toString("hex");
  const detailHash = detailHashOf(record, salt);
  const hash = hashOf(record, seq, chain.hash, detailHash);
  record.seal = { seq, prevHash: chain.hash, detailHash, hash };
  record.sealSalt = salt;
  db.consents.push(record);
  chain.seq = seq;
  chain.hash = hash;
}

/** Privacy erase of a whole entry: only its number and fingerprints stay, which say nothing about the person. */
export function markErased(db: Vault, record: ConsentRecord, now: Date = new Date()): void {
  if (record.seal) db.consentChain.erased.push({ seq: record.seal.seq, prevHash: record.seal.prevHash, hash: record.seal.hash, at: now.toISOString() });
}

/** Privacy erase of an opt-out that is kept: the wording, the IP address and the salt go. */
export function eraseDetail(record: ConsentRecord, now: Date = new Date()): void {
  delete record.textShown;
  delete record.ipAddress;
  delete record.sealSalt;
  record.detailErasedAt = now.toISOString();
}

export type VaultEntryStatus =
  /** Matches its fingerprint. */
  | "verified"
  /** Matches, with the wording and IP address removed by a privacy erase. */
  | "verified_detail_erased"
  /** From before the chain existed. */
  | "not_recorded"
  /** Encrypted text this server can't read, so the wording can't be checked. */
  | "unreadable"
  /** Does not match its fingerprint. */
  | "changed";

export function vaultEntryStatus(record: ConsentRecord): VaultEntryStatus {
  const seal = record.seal;
  if (!seal) return "not_recorded";
  if (hashOf(record, seal.seq, seal.prevHash, seal.detailHash) !== seal.hash) return "changed";
  if (record.detailErasedAt) return record.textShown || record.ipAddress ? "changed" : "verified_detail_erased";
  if ([record.textShown, record.ipAddress, record.sealSalt].some(isEncryptedValue)) return "unreadable";
  return record.sealSalt && detailHashOf(record, record.sealSalt) === seal.detailHash ? "verified" : "changed";
}

export interface VaultCheck {
  /** True when every link is there, in order, and matches. */
  intact: boolean;
  /** Links checked, erased ones included. */
  links: number;
  erased: number;
  /** Entries from before the chain existed. */
  notRecorded: number;
  unreadable: number;
  /** The first link number that is missing, repeated or doesn't match. */
  brokenAt?: number;
  /** Fingerprint of the newest entry. Keep it with an export to prove later that nothing before it changed. */
  headHash: string;
}

/** Walks the whole chain from the first link to the newest. */
export function verifyConsentVault(db: Vault): VaultCheck {
  const links = [
    ...db.consents.flatMap((record) => (record.seal ? [{ ...record.seal, status: vaultEntryStatus(record) }] : [])),
    ...db.consentChain.erased.map((stub) => ({ ...stub, status: "verified" as const })),
  ].sort((a, b) => a.seq - b.seq);
  let prevHash = START;
  let brokenAt: number | undefined;
  for (let index = 0; index < links.length && brokenAt === undefined; index += 1) {
    const link = links[index];
    if (link.seq !== index + 1 || link.prevHash !== prevHash || link.status === "changed") brokenAt = Math.min(link.seq, index + 1);
    prevHash = link.hash;
  }
  // The newest entries can only go missing without a gap, so the end is checked against the saved head.
  if (brokenAt === undefined && (links.length !== db.consentChain.seq || prevHash !== db.consentChain.hash)) brokenAt = links.length + 1;
  return {
    intact: brokenAt === undefined,
    links: links.length,
    erased: db.consentChain.erased.length,
    notRecorded: db.consents.filter((record) => !record.seal).length,
    unreadable: links.filter((link) => link.status === "unreadable").length,
    ...(brokenAt === undefined ? {} : { brokenAt }),
    headHash: db.consentChain.hash,
  };
}

/** An IP address worth storing: a real IPv4 or IPv6 address, or nothing. "unknown" is never stored as one. */
export function consentIp(raw: string | undefined): string | undefined {
  const value = raw?.trim().replace(/^::ffff:(?=\d+\.)/i, "") ?? "";
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) return value.split(".").every((part) => Number(part) <= 255) ? value : undefined;
  return value.length <= 45 && value.includes(":") && /^[0-9a-f:]+$/i.test(value) ? value.toLowerCase() : undefined;
}
