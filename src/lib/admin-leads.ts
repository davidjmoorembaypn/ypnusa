import { latestConsent } from "@/lib/consent";
import { zipPlace } from "@/lib/geo/zip-geo";
import { leadContext } from "@/lib/lead-agent/context";
import { readinessFor } from "@/lib/lead-agent/readiness";
import type { ChatMessageRecord, ChatSessionRecord, ConsentChannel, DbShape, LoanProgram } from "@/lib/types";
import { californiaDay } from "@/lib/zip-checks";

/**
 * What the owner sees at /admin/leads. Read-only. Callers must have checked for an admin first.
 *
 * Left out on purpose: a loan officer's own private chats with Cerebro in the dashboard. The
 * homepage demo is never stored, so it can't appear here.
 */
export const FEED_KINDS = { all: "All", lead: "Borrower leads", zip: "ZIP checks", chat: "Cerebro transcripts" } as const;
export type FeedKind = keyof typeof FEED_KINDS;

export const PROGRAM_LABELS: Readonly<Record<LoanProgram, string>> = {
  FHA: "FHA",
  VA: "VA",
  CONVENTIONAL: "Conventional",
  DSCR: "DSCR",
  HELOC: "HELOC",
  REFI: "Refinance",
  JUMBO: "Jumbo",
};
export const PROGRAM_FILTERS: ReadonlyArray<readonly [string, string]> = [...Object.entries(PROGRAM_LABELS), ["HEIR", "Probate / Heir Buyout"]];

/**
 * Leads never record that someone read about probate (the source tag is neutral on purpose), so
 * this finds only people who brought it up themselves in a chat.
 */
const HEIR_WORDS = /\b(probate|inherit(ed|ance|ing)?|heirs?|(passed away|died) and left|buy(ing)? out my (brother|sister|sibling)s?)\b/i;

export interface FeedItem {
  kind: Exclude<FeedKind, "all">;
  id: string;
  at: string;
  title: string;
  zip: string;
  place: string;
  program: string;
  readiness: number | null;
  note: string;
}

export type LeadDb = Pick<
  DbShape,
  "borrowerLeads" | "crmLeads" | "chatSessions" | "appointments" | "cerebroActions" | "loanOfficers" | "consents" | "zipCheckDays"
>;

function place(zip: string | undefined): string {
  const found = zip ? zipPlace(zip) : null;
  return found ? `${found.city}, ${found.state}` : "";
}

const borrowerChat = (chat: ChatSessionRecord) => chat.mode !== "mlo_dashboard" && chat.messages.some((message) => message.role === "user");
const aboutInheritance = (chat: ChatSessionRecord | undefined) =>
  Boolean(chat?.messages.some((message) => message.role === "user" && HEIR_WORDS.test(message.content)));
const stamp = (iso: string) => Date.parse(iso) || 0;

export interface LeadFilters {
  kind: FeedKind;
  zip: string;
  program: string;
}

export function cleanFilters(input: Record<string, string | string[] | undefined>): LeadFilters {
  const one = (key: string) => (typeof input[key] === "string" ? (input[key] as string).trim() : "");
  const kind = one("show");
  return {
    kind: Object.hasOwn(FEED_KINDS, kind) ? (kind as FeedKind) : "all",
    zip: /^\d{5}$/.test(one("zip")) ? one("zip") : "",
    program: PROGRAM_FILTERS.some(([id]) => id === one("program")) ? one("program") : "",
  };
}

export function leadFeed(db: LeadDb, filters: LeadFilters, now = new Date()): FeedItem[] {
  const items: FeedItem[] = [];
  const { kind, zip, program } = filters;
  const keep = (itemZip: string | undefined, itemProgram: LoanProgram | undefined, heir: boolean) =>
    (!zip || itemZip === zip) && (!program || (program === "HEIR" ? heir : itemProgram === program));

  if (kind === "all" || kind === "lead") {
    for (const lead of db.borrowerLeads) {
      const context = leadContext(db, lead);
      if (!keep(lead.answers.zip, lead.answers.loanProgram, aboutInheritance(context.chat))) continue;
      items.push({
        kind: "lead",
        id: lead.id,
        at: lead.createdAt,
        title: lead.answers.name || "Name not given",
        zip: lead.answers.zip ?? "",
        place: place(lead.answers.zip),
        program: PROGRAM_LABELS[lead.answers.loanProgram] ?? "",
        readiness: readinessFor(context, now).score,
        note: officerName(db, lead.assignedLoId),
      });
    }
  }
  if (kind === "all" || kind === "chat") {
    for (const chat of db.chatSessions) {
      const fields = chat.capturedFields;
      if (!borrowerChat(chat) || !keep(fields.zip, fields.program, aboutInheritance(chat))) continue;
      items.push({
        kind: "chat",
        id: chat.id,
        at: chat.updatedAt || chat.createdAt,
        title: fields.name || (chat.audience === "officer" ? "Loan officer visitor" : "Visitor"),
        zip: fields.zip ?? "",
        place: place(fields.zip) || [fields.city, fields.state].filter(Boolean).join(", "),
        program: fields.program ? PROGRAM_LABELS[fields.program] : "",
        readiness: null,
        note: `${chat.messages.length} messages${chat.borrowerLeadId ? ", became a lead" : ""}`,
      });
    }
  }
  // A ZIP code check carries no loan program, so a program filter leaves these out.
  if ((kind === "all" || kind === "zip") && !program) {
    for (const row of db.zipCheckDays) {
      if (zip && row.zip !== zip) continue;
      const count = row.open + row.claimed;
      items.push({
        kind: "zip",
        id: `${row.day}-${row.zip}`,
        at: `${row.day}T20:00:00.000Z`,
        title: `${row.zip} checked ${count} ${count === 1 ? "time" : "times"}`,
        zip: row.zip,
        place: place(row.zip),
        program: "",
        readiness: null,
        note: [row.open ? `${row.open} open` : "", row.claimed ? `${row.claimed} claimed` : ""].filter(Boolean).join(", "),
      });
    }
  }
  return items.sort((a, b) => stamp(b.at) - stamp(a.at));
}

export interface LeadKpis {
  checks: { today: number; week: number; month: number };
  leads: { total: number; week: number };
  averageReadiness: number | null;
  topZips: Array<{ zip: string; place: string; count: number }>;
}

export function leadKpis(db: LeadDb, now = new Date()): LeadKpis {
  const from = (days: number) => californiaDay(now.getTime() - (days - 1) * 86_400_000);
  const count = (days: number) => db.zipCheckDays.filter((row) => row.day >= from(days)).reduce((sum, row) => sum + row.open + row.claimed, 0);
  const byZip = new Map<string, number>();
  for (const row of db.zipCheckDays) if (row.day >= from(30)) byZip.set(row.zip, (byZip.get(row.zip) ?? 0) + row.open + row.claimed);
  const scores = db.borrowerLeads.map((lead) => readinessFor(leadContext(db, lead), now).score);
  return {
    checks: { today: count(1), week: count(7), month: count(30) },
    leads: { total: db.borrowerLeads.length, week: db.borrowerLeads.filter((lead) => now.getTime() - stamp(lead.createdAt) <= 7 * 86_400_000).length },
    averageReadiness: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    topZips: [...byZip]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([zip, total]) => ({ zip, place: place(zip), count: total })),
  };
}

function officerName(db: LeadDb, id: string): string {
  return db.loanOfficers.find((officer) => officer.id === id)?.name ?? "No officer assigned";
}

const TIMELINES: Record<string, string> = {
  lt_30: "Under 30 days",
  "1_3_months": "1 to 3 months",
  "3_6_months": "3 to 6 months",
  "6_plus_months": "6 months or more",
  unsure: "Not sure",
};
const CHANNELS: ReadonlyArray<readonly [ConsentChannel, string]> = [
  ["email", "Email"],
  ["sms", "Texts"],
  ["call", "Calls"],
  ["ai_voice", "AI voice calls"],
];

export interface LeadDetail {
  title: string;
  at: string;
  /** Goal, Program, Price range, Area, Timeline, Readiness score. */
  summary: Array<[string, string]>;
  contact: Array<[string, string]>;
  consent: Array<[string, string]>;
  assigned: string;
  messages: ChatMessageRecord[];
}

/** One lead or chat in full, or null when it isn't one this page may show. */
export function leadDetail(db: LeadDb, kind: string, id: string, now = new Date()): LeadDetail | null {
  const asked = kind === "chat" ? db.chatSessions.find((item) => item.id === id) : undefined;
  if (kind === "chat" && (!asked || !borrowerChat(asked))) return null;
  const leadId = asked ? asked.borrowerLeadId : kind === "lead" ? id : undefined;
  const lead = leadId ? db.borrowerLeads.find((item) => item.id === leadId) : undefined;
  if (!lead && !asked) return null;
  const context = lead ? leadContext(db, lead) : null;
  const chat = asked ?? context?.chat;
  const fields: ChatSessionRecord["capturedFields"] = chat?.capturedFields ?? {};
  const answers = lead?.answers;
  const none = "Not given";
  const dollars = (value: number | undefined) => (value ? `$${value.toLocaleString("en-US")}` : "");
  const zip = answers?.zip ?? fields.zip;
  const program = answers?.loanProgram ?? fields.program;
  const readiness = context ? readinessFor(context, now) : null;
  const consent: Array<[string, string]> = lead
    ? CHANNELS.map(([channel, label]) => {
        const latest = latestConsent(db, lead.id, channel);
        return [label, latest ? `${latest.granted ? "Yes" : "No, opted out"} (${latest.at.slice(0, 10)})` : "No record"];
      })
    : [["Contact", fields.consent === true ? "Yes, in chat" : fields.consent === false ? "No" : "Not asked"]];
  return {
    title: answers?.name || fields.name || (chat?.audience === "officer" ? "Loan officer visitor" : "Visitor"),
    at: lead?.createdAt ?? chat?.createdAt ?? "",
    summary: [
      ["Goal", answers?.refinanceGoal || answers?.purchaseRefiIntent || fields.leadType || none],
      ["Program", program ? PROGRAM_LABELS[program] : none],
      ["Price range", fields.priceRange || lead?.prequalRequest?.targetPrice || dollars(answers?.targetLoanAmountUsd) || dollars(answers?.estimatedHomeValueUsd) || none],
      ["Area", [zip, place(zip) || [fields.city, fields.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || none],
      ["Timeline", answers?.timeline ? (TIMELINES[answers.timeline] ?? answers.timeline) : fields.timeline ? TIMELINES[fields.timeline] : none],
      ["Readiness score", readiness ? `${readiness.score}/100, from fixed rules` : "Scored once it becomes a lead"],
    ],
    contact: [
      ["Email", answers?.email || fields.email || none],
      ["Phone", answers?.phone || fields.phone || none],
    ],
    consent,
    assigned: lead ? officerName(db, lead.assignedLoId) : "Not sent to a loan officer",
    messages: chat && borrowerChat(chat) ? chat.messages : [],
  };
}

export const LEAD_COLUMNS = ["Date", "Name", "Email", "Phone", "ZIP code", "Area", "Program", "Timeline", "Readiness", "Email consent", "Text consent", "Call consent", "Loan officer", "Source"] as const;
export const ZIP_COLUMNS = ["Day", "ZIP code", "Area", "Checks", "Found open", "Found claimed"] as const;

export function leadRows(db: LeadDb, now = new Date()): Array<Record<string, string>> {
  return [...db.borrowerLeads]
    .sort((a, b) => stamp(b.createdAt) - stamp(a.createdAt))
    .map((lead) => {
      const { answers } = lead;
      const consent = (channel: ConsentChannel) => {
        const latest = latestConsent(db, lead.id, channel);
        return latest ? (latest.granted ? "Yes" : "No, opted out") : "No record";
      };
      return {
        Date: lead.createdAt,
        Name: answers.name ?? "",
        Email: answers.email ?? "",
        Phone: answers.phone ?? "",
        "ZIP code": answers.zip ?? "",
        Area: place(answers.zip),
        Program: PROGRAM_LABELS[answers.loanProgram] ?? "",
        Timeline: answers.timeline ? (TIMELINES[answers.timeline] ?? answers.timeline) : "",
        Readiness: String(readinessFor(leadContext(db, lead), now).score),
        "Email consent": consent("email"),
        "Text consent": consent("sms"),
        "Call consent": consent("call"),
        "Loan officer": officerName(db, lead.assignedLoId),
        Source: lead.funnelSource ?? "",
      };
    });
}

export function zipRows(db: LeadDb): Array<Record<string, string>> {
  return [...db.zipCheckDays]
    .sort((a, b) => b.day.localeCompare(a.day) || a.zip.localeCompare(b.zip))
    .map((row) => ({
      Day: row.day,
      "ZIP code": row.zip,
      Area: place(row.zip),
      Checks: String(row.open + row.claimed),
      "Found open": String(row.open),
      "Found claimed": String(row.claimed),
    }));
}
