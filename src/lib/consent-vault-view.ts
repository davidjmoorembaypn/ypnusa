import { trackerOfficerIds, type TrackerViewer } from "./borrower-tracker";
import { vaultEntryStatus, verifyConsentVault, type VaultEntryStatus } from "./consent-vault";
import { isEncryptedValue } from "./crypto/pii";
import { toCsv } from "./csv";
import { readDb } from "./db";
import type { ConsentChannel, ConsentRecord } from "./types";

/**
 * The consent records of one loan officer's own borrowers, for /dashboard/consent-vault and its CSV.
 * The viewer always comes from the session. Another officer's borrowers are never counted or shown.
 */

export const CHANNEL_LABEL: Record<ConsentChannel, string> = { email: "Email", sms: "Text", call: "Phone call", ai_voice: "AI voice call" };

export const STATUS_LABEL: Record<VaultEntryStatus, string> = {
  verified: "Matches",
  verified_detail_erased: "Matches, details erased on request",
  not_recorded: "Older record, no fingerprint",
  unreadable: "Couldn't be checked",
  changed: "Changed since it was saved",
};

const SOURCE_LABEL: ReadonlyArray<[prefix: string, label: string]> = [
  ["intake_form", "Intake form"],
  ["chat_assistant", "Chat with Cerebro"],
  ["sms_start", "START text"],
  ["sms_stop", "STOP text"],
  ["sms_reply", "Text reply"],
  ["voice_call", "Phone call"],
  ["officer_marked", "Marked by you"],
  ["lead_webhook", "Sent in by a partner"],
  ["email_unsubscribe_page", "Unsubscribe link"],
  ["email_one_click_unsubscribe", "Unsubscribe link"],
];

/** Falls back to the saved value with underscores opened up, so an unknown source is shown, not hidden. */
export function sourceLabel(source: string | undefined): string {
  if (!source) return "Not recorded";
  const known = SOURCE_LABEL.find(([prefix]) => source === prefix || source.startsWith(`${prefix}:`));
  return known ? known[1] : source.replace(/[_:]+/g, " ").trim();
}

export interface VaultRow {
  id: string;
  at: string;
  leadId: string;
  borrower: string;
  channel: ConsentChannel;
  granted: boolean;
  source: string;
  capturedOn?: string;
  wording?: string;
  wordingVersion?: string;
  ipAddress?: string;
  recordNumber?: number;
  fingerprint?: string;
  status: VaultEntryStatus;
}

export interface VaultFilter {
  /** Matches a name, email, phone number or lead number. */
  search?: string;
  channel?: ConsentChannel;
  answer?: "yes" | "no";
}

export interface VaultView {
  /** Newest first, after the filter. */
  rows: VaultRow[];
  /** How many of this officer's records there are before the filter. */
  total: number;
  /** Whether the whole ledger's chain is unbroken. */
  intact: boolean;
  /** Records of this officer that no longer match their fingerprint. */
  changed: number;
  /** Records of this officer that couldn't be checked, because their text can't be read here. */
  unreadable: number;
  /** Fingerprint of the newest entry in the ledger, to keep with an export. */
  headHash: string;
  checkedAt: string;
}

const MAX_SEARCH = 80;

export function parseVaultFilter(params: Record<string, string | string[] | undefined>): VaultFilter {
  const one = (key: string) => (Array.isArray(params[key]) ? params[key][0] : params[key])?.trim() ?? "";
  const search = one("q").slice(0, MAX_SEARCH);
  const channel = one("channel");
  const answer = one("answer");
  return {
    ...(search ? { search } : {}),
    ...(Object.hasOwn(CHANNEL_LABEL, channel) ? { channel: channel as ConsentChannel } : {}),
    ...(answer === "yes" || answer === "no" ? { answer } : {}),
  };
}

/** Encrypted text this server has no key for is left out, never shown as if it were the wording. */
const readable = (value: string | undefined) => (value && !isEncryptedValue(value) ? value : undefined);

const digits = (value: string | undefined) => (value ?? "").replace(/\D/g, "");

export function vaultViewFor(viewer: TrackerViewer, filter: VaultFilter = {}, now: Date = new Date()): VaultView {
  const db = readDb();
  const ids = trackerOfficerIds(viewer);
  const leads = new Map(db.borrowerLeads.filter((lead) => ids.has(lead.assignedLoId)).map((lead) => [lead.id, lead]));
  const own = db.consents.filter((record) => leads.has(record.borrowerLeadId));

  const text = filter.search?.toLowerCase();
  // Only a search that is a phone number as a whole is matched on digits: "pat 2" must not match every number with a 2.
  const number = filter.search && /^[\d\s().+-]+$/.test(filter.search) ? digits(filter.search) : "";
  const matches = (record: ConsentRecord) => {
    if (filter.channel && record.channel !== filter.channel) return false;
    if (filter.answer && record.granted !== (filter.answer === "yes")) return false;
    if (!text) return true;
    const lead = leads.get(record.borrowerLeadId);
    if (number.length >= 4 && digits(lead?.answers.phone).includes(number)) return true;
    return [lead?.answers.name, lead?.answers.email, record.borrowerLeadId].some((value) => value?.toLowerCase().includes(text));
  };

  const rows = own.filter(matches).map((record): VaultRow => {
    const lead = leads.get(record.borrowerLeadId);
    return {
      id: record.id,
      at: record.at,
      leadId: record.borrowerLeadId,
      borrower: lead?.answers.name?.trim() || "Borrower",
      channel: record.channel,
      granted: record.granted,
      source: sourceLabel(record.source),
      capturedOn: record.capturedOn,
      wording: readable(record.textShown),
      wordingVersion: record.textVersion,
      ipAddress: readable(record.ipAddress),
      recordNumber: record.seal?.seq,
      fingerprint: record.seal?.hash,
      status: vaultEntryStatus(record),
    };
  });
  rows.sort((a, b) => b.at.localeCompare(a.at) || (b.recordNumber ?? 0) - (a.recordNumber ?? 0));
  const check = verifyConsentVault(db);
  return {
    rows,
    total: own.length,
    intact: check.intact,
    changed: own.filter((record) => vaultEntryStatus(record) === "changed").length,
    unreadable: own.filter((record) => vaultEntryStatus(record) === "unreadable").length,
    headHash: check.headHash,
    checkedAt: now.toISOString(),
  };
}

const CSV_COLUMNS = [
  "Date (UTC)", "Lead number", "Borrower", "Channel", "Answer", "How it was given", "Page", "Exact wording shown", "Wording version",
  "IP address", "Record number", "Fingerprint", "Check", "Checked at (UTC)", "Newest fingerprint in the vault",
] as const;

const NOT_RECORDED = "not recorded";

/** Missing facts say "not recorded". They are never guessed. */
export function vaultCsv(view: VaultView): string {
  return toCsv(CSV_COLUMNS, view.rows.map((row) => ({
    "Date (UTC)": row.at,
    "Lead number": row.leadId,
    Borrower: row.borrower,
    Channel: CHANNEL_LABEL[row.channel],
    Answer: row.granted ? "Yes" : "No (opted out)",
    "How it was given": row.source,
    Page: row.capturedOn ?? NOT_RECORDED,
    "Exact wording shown": row.wording ?? NOT_RECORDED,
    "Wording version": row.wordingVersion ?? NOT_RECORDED,
    "IP address": row.ipAddress ?? NOT_RECORDED,
    "Record number": row.recordNumber?.toString() ?? NOT_RECORDED,
    Fingerprint: row.fingerprint ?? NOT_RECORDED,
    Check: STATUS_LABEL[row.status],
    "Checked at (UTC)": view.checkedAt,
    "Newest fingerprint in the vault": view.headHash,
  })));
}
