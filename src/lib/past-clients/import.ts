import { normalizeContactZip, parseCsv } from "../csv";
import { phoneKey } from "../phone-key";
import { scrubSensitive } from "../sensitive-data";

/**
 * Reads a loan officer's own list of closed loans from CSV text. Only the columns below are read.
 * Everything else in the file (a Social Security number, a birth date, notes) is never kept.
 */

export const PAST_CLIENT_COLUMNS = ["borrowerName", "propertyAddress", "zipCode", "loanAmount", "estimatedRate", "closeDate", "ltvEstimate", "homeValue", "email", "phone"] as const;
type Column = (typeof PAST_CLIENT_COLUMNS)[number];

/** Most rows one officer can keep. */
export const MAX_PAST_CLIENTS = 2000;
export const MAX_IMPORT_BYTES = 1_000_000;

const ALIASES: Record<Column, readonly string[]> = {
  borrowerName: ["borrowername", "borrower", "name", "clientname", "client", "fullname"],
  propertyAddress: ["propertyaddress", "address", "property", "subjectproperty", "streetaddress"],
  zipCode: ["zipcode", "zip", "postalcode", "propertyzip", "propertyzipcode"],
  loanAmount: ["loanamount", "amount", "loanamt", "originalloanamount"],
  estimatedRate: ["estimatedrate", "rate", "interestrate", "noterate"],
  closeDate: ["closedate", "closingdate", "closed", "fundeddate", "fundingdate"],
  ltvEstimate: ["ltvestimate", "ltv", "estimatedltv", "currentltv"],
  homeValue: ["homevalue", "homevalueatclosing", "propertyvalue", "appraisedvalue", "appraisal", "purchaseprice", "salesprice", "saleprice"],
  email: ["email", "emailaddress", "borroweremail"],
  phone: ["phone", "phonenumber", "mobile", "cell", "borrowerphone"],
};

export interface PastClientInput {
  borrowerName: string;
  propertyAddress?: string;
  email?: string;
  phone?: string;
  zipCode?: string;
  loanAmountUsd?: number;
  ratePct?: number;
  closeDate?: string;
  ltvPct?: number;
  homeValueUsd?: number;
}

export interface PastClientImport {
  clients: PastClientInput[];
  /** Row numbers as a spreadsheet shows them (the header is row 1), with what to fix. */
  skipped: Array<{ row: number; reason: string }>;
  /** Cells that couldn't be read and were left blank, with the row kept. */
  blanked: Array<{ row: number; column: Column }>;
  missingColumns: Column[];
  ignoredColumns: string[];
  /** Rows past the limit. */
  overLimit: number;
}

const key = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");
/** No cell we read is longer than this. Longer ones are left blank, so a huge cell can't slow the server down. */
const MAX_CELL = 254;
const plainNumber = (raw: string) => (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : Number.NaN);
const amount = (raw: string) => plainNumber(raw.trim().replace(/^\$/, "").replaceAll(",", "").trim());
const percent = (raw: string) => plainNumber(raw.trim().replace(/%$/, "").trim());
const within = (value: number, min: number, max: number) => (value >= min && value <= max ? value : undefined);
const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** "6.875", "6.875%" or a spreadsheet's 0.06875. Anything outside 0.5% to 20% is not a mortgage rate. */
export function readRate(raw: string): number | undefined {
  const value = percent(raw);
  return within(round3(value <= 0.2 && !raw.includes("%") ? value * 100 : value), 0.5, 20);
}

/** "72", "72%" or a spreadsheet's 0.72. */
export function readLtv(raw: string): number | undefined {
  const value = percent(raw);
  return within(round3(value <= 2 && !raw.includes("%") ? value * 100 : value), 1, 200);
}

/** YYYY-MM-DD, or month first (3/14/2021, 3-14-21). A date that doesn't exist or hasn't happened is not used. */
export function readDate(raw: string, now: Date): string | undefined {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(raw);
  const us = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})$/.exec(raw);
  if (!iso && !us) return undefined;
  const [year, month, day] = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : [Number(us![3]), Number(us![1]), Number(us![2])];
  // "99" is 1999, not 2099: a loan on this list has already closed.
  const full = year >= 100 ? year : 2000 + year > now.getUTCFullYear() ? 1900 + year : 2000 + year;
  const date = new Date(Date.UTC(full, month - 1, day));
  if (date.getUTCFullYear() !== full || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return full >= 1970 && date.getTime() <= now.getTime() ? date.toISOString().slice(0, 10) : undefined;
}

/** Cut before the scrub to keep it quick, with room for a number that starts near the end to be seen whole. */
const text = (raw: string, max: number) => scrubSensitive(raw.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max + 40)).slice(0, max).trim();

/** Letters and digits of any alphabet, so two names in Chinese or Arabic never look the same. */
export const identity = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/** The same person and home, so a second upload updates instead of doubling. With no address, the email or phone tells two people with one name apart. */
export function clientKey(client: Pick<PastClientInput, "borrowerName" | "propertyAddress" | "email" | "phone">): string {
  return `${identity(client.borrowerName)}|${identity(client.propertyAddress ?? "") || client.email || client.phone || ""}`;
}

export function parsePastClients(csv: string, now: Date = new Date()): PastClientImport {
  const [header = [], ...rows] = parseCsv(csv);
  const keys = header.map(key);
  const at = new Map<Column, number>();
  for (const column of PAST_CLIENT_COLUMNS) {
    const index = keys.findIndex((item) => ALIASES[column].includes(item));
    if (index >= 0) at.set(column, index);
  }
  const used = new Set(at.values());
  const result: PastClientImport = {
    clients: [], skipped: [], blanked: [], overLimit: 0,
    missingColumns: PAST_CLIENT_COLUMNS.filter((column) => !at.has(column)),
    ignoredColumns: header.filter((name, index) => name.trim() && !used.has(index)).map((name) => name.trim().slice(0, 40)),
  };
  if (!at.has("borrowerName")) return result;

  const byKey = new Map<string, PastClientInput>();
  rows.forEach((row, index) => {
    const line = index + 2;
    const cell = (column: Column) => (at.has(column) ? (row[at.get(column)!] ?? "").trim() : "");
    const read = <T>(column: Column, reader: (raw: string) => T | undefined): T | undefined => {
      const raw = cell(column);
      if (!raw) return undefined;
      const value = raw.length > MAX_CELL ? undefined : reader(raw);
      if (value === undefined) result.blanked.push({ row: line, column });
      return value;
    };
    const borrowerName = text(cell("borrowerName"), 100);
    if (!borrowerName) {
      result.skipped.push({ row: line, reason: "no borrower name" });
      return;
    }
    const client: PastClientInput = {
      borrowerName,
      propertyAddress: text(cell("propertyAddress"), 160) || undefined,
      zipCode: read("zipCode", (raw) => normalizeContactZip(raw) || undefined),
      loanAmountUsd: read("loanAmount", (raw) => within(Math.round(amount(raw)), 1_000, 100_000_000)),
      ratePct: read("estimatedRate", readRate),
      closeDate: read("closeDate", (raw) => readDate(raw, now)),
      ltvPct: read("ltvEstimate", readLtv),
      homeValueUsd: read("homeValue", (raw) => within(Math.round(amount(raw)), 10_000, 100_000_000)),
      email: read("email", (raw) => (raw.length <= 254 && /^[^\s@,;<>"?&]+@[^\s@,;<>"?&]+\.[^\s@,;<>"?&]+$/.test(raw) ? raw.toLowerCase() : undefined)),
      phone: read("phone", (raw) => (phoneKey(raw).length === 10 ? phoneKey(raw) : undefined)),
    };
    const id = clientKey(client);
    if (!byKey.has(id) && byKey.size >= MAX_PAST_CLIENTS) result.overLimit += 1;
    else byKey.set(id, client);
  });
  result.clients = [...byKey.values()];
  return result;
}
