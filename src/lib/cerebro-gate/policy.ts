import type { ComplianceFinding } from "@/lib/growth/compliance";

/**
 * The one place Cerebro's sending rules live: what may go out, what is held for a person, and the
 * limits. Change a rule here and raise POLICY_VERSION: messages held under the old rules (P2 and
 * P3 only) are then looked at again by the replay worker, and every audit line says which version
 * decided.
 *
 * This is the code side of the rules, not legal advice. Hours marked "secondary" were read on a
 * law firm or industry page, not in the statute itself: see docs/CEREBRO_COMPLIANCE.md for the
 * sources, the dates they were read, and what a lawyer still has to confirm.
 */
export const POLICY_VERSION = "2026-12-29.1";

/**
 * P1: a person must look, and nothing releases it by itself, ever.
 * P2: likely an advertising rule. Looked at again when the rules change.
 * P3: wording a person should glance at. Not held when an officer already approved the message.
 */
export type Severity = "P1" | "P2" | "P3";
export type GateChannel = "sms" | "email" | "gbp" | "schema" | "crm";

/** Local hours in which a text may go out: from `start` up to, not including, `end`. Null: not that day. */
export interface TextingHours {
  weekday: readonly [start: number, end: number];
  saturday: readonly [start: number, end: number];
  sunday: readonly [start: number, end: number] | null;
  /** False: no texts on US federal holidays. */
  holidays: boolean;
  source: string;
  /** "official": read in the rule or statute. "secondary": read on another site, confirm before relying on it. */
  read: "official" | "secondary";
}

const everyDay = (start: number, end: number, source: string, read: TextingHours["read"]): TextingHours => ({
  weekday: [start, end], saturday: [start, end], sunday: [start, end], holidays: true, source, read,
});

export interface Tripwire {
  id: string;
  severity: Severity;
  /** Tested against each normalized reading of the text (lower case, disguises removed). */
  pattern: RegExp;
  /** What the officer sees. */
  message: string;
}

export const CEREBRO_POLICY = {
  version: POLICY_VERSION,

  sms: {
    /** Texts need the approved carrier registration (A2P 10DLC). Until then nothing is sent. */
    requireApprovedCampaign: true,
    /** Texts need a consent entry captured on ypnus.com or by a START reply (src/lib/consent.ts). */
    requireRecordedConsent: true,
    federalHours: everyDay(8, 21, "47 CFR 64.1200(c)(1)", "official"),
    /** Used when the state is not known. The narrowest of every window below. */
    unknownStateHours: { weekday: [9, 19], saturday: [9, 19], sunday: null, holidays: false, source: "narrowest of the listed states", read: "official" } as TextingHours,
    stateHours: {
      FL: everyDay(8, 20, "Fla. Stat. 501.616(6)(a)", "official"),
      WA: everyDay(8, 20, "RCW 80.36.390(8)", "official"),
      MD: everyDay(8, 20, "Md. Code, Com. Law 14-4502(c)(1)", "official"),
      TX: { weekday: [9, 21], saturday: [9, 21], sunday: [12, 21], holidays: true, source: "Tex. Bus. & Com. Code 301.051(b)(2)", read: "official" },
      OK: everyDay(8, 20, "15 O.S. 775C.4", "secondary"),
      CT: everyDay(9, 20, "Conn. Gen. Stat. 42-288a", "secondary"),
      PA: { weekday: [9, 19], saturday: [9, 19], sunday: null, holidays: false, source: "73 P.S. 2245, Act 47 of 2026", read: "secondary" },
      LA: { weekday: [8, 20], saturday: [8, 20], sunday: null, holidays: false, source: "La. R.S. 45:811", read: "secondary" },
      AL: { weekday: [8, 20], saturday: [8, 20], sunday: null, holidays: false, source: "Ala. Admin. Code 770-X-5-.17", read: "secondary" },
    } as Readonly<Record<string, TextingHours>>,
  },

  /** Google Business Profile. Anything not in `allow` waits for a person. */
  gbp: {
    allow: ["post", "reply", "reviews", "locations", "choose", "disconnect"] as readonly string[],
    /** Changing who or where the business is can get a profile suspended. */
    quarantineP1: ["name", "title", "categories", "address", "phone", "website", "open_state", "verification", "admins", "delete"] as readonly string[],
    maxPostsPerRun: 1,
  },

  /** Automatic changes to page data (schema) and to feeds: how much one run may change. */
  sync: {
    /** The site optimizer's own limit (MAX_AUTO_CHANGES_PER_RUN) is lower and still applies. */
    maxSchemaPagesPerRun: 10,
    maxFeedItemsPerRun: 200,
    /** A run that would remove more than this share of what is there is probably a broken source. */
    maxRemovedShare: 0.1,
  },

  /** What a lead sent to an officer's own CRM may carry (src/lib/integrations/crm/link.ts sends these). */
  crm: {
    allowedFields: [
      "name", "email", "phone", "contactConsent", "zip", "loanProgram", "purchaseOrRefinance", "timeline", "creditBand",
      "propertyType", "occupancy", "loanPurpose", "priceRange", "firstTimeBuyer", "leadQuality", "urgency", "stage", "createdAt", "borrowerLeadId", "source",
    ] as readonly string[],
    /** Never, whatever a mapping asks for: identity numbers and anything lending may not turn on. */
    forbiddenFields: /(ssn|social.?security|tax.?id|passport|driver|bank|account.?number|routing|birth|\bdob\b|\bage\b|race|ethnic|religion|national.?origin|marital|sex\b|gender|disab|familial)/i,
  },

  classifier: {
    timeoutMs: 3_000,
    /** True once an AI checker is connected: a missing one then holds everything. */
    required: false,
  },

  /** Which findings of the existing copy checker (src/lib/growth/compliance.ts) hold a message, and how firmly. */
  findingSeverity: {
    fair_housing_preference: "P1",
    sensitive_number: "P1",
    guaranteed_approval: "P1",
    superlative_rate_claim: "P2",
    trigger_terms: "P2",
    results_guarantee: "P2",
    government_affiliation: "P2",
    no_cost_claim: "P2",
    urgency_pressure: "P3",
    preapproved_wording: "P3",
  } as Readonly<Partial<Record<ComplianceFinding["id"], Severity>>>,

  /** Extra patterns for what the copy checker does not look for. */
  tripwires: [
    { id: "wire_instructions", severity: "P1", pattern: /\b(wire|zelle|cash\s?app|venmo|gift\s?cards?|crypto|bitcoin)\b.{0,60}\b(funds?|money|deposit|payment|closing|fees?|to)\b/i, message: "It asks for money to be sent. Payment instructions are never sent by Cerebro." },
    { id: "identity_request", severity: "P1", pattern: /\b(send|text|reply\s+with|provide|confirm)\b.{0,40}\b(ssn|social\s+security|date\s+of\s+birth|bank\s+account|routing\s+number|password)\b/i, message: "It asks for a private number by message." },
    { id: "protected_class", severity: "P1", pattern: /\b(no\s+section\s*8|english\s+speakers?\s+only|christian\s+(neighbou?rhood|community)|(white|black|asian|hispanic|jewish|muslim)\s+(neighbou?rhood|area|buyers?|families)|safe\s+neighbou?rhood|no\s+(kids|children))\b/i, message: "It can read as a preference about who may live somewhere (Fair Housing)." },
    { id: "approval_promise", severity: "P1", pattern: /\b(guarantee[ds]?|100\s?%|instant(ly)?)\b.{0,20}\b(approv\w*|loan|funding|closing)\b|\bapproval\s+(is\s+)?guaranteed\b/i, message: "It promises an approval or a loan." },
    { id: "credit_decision", severity: "P1", pattern: /\b(you\s*('?re|\s+are|\s+have\s+been)\s+(pre-?)?(approved|denied|declined)|your\s+loan\s+(is|was|has\s+been)\s+(approved|denied|declined))\b/i, message: "It states a credit decision. Cerebro never makes or announces one." },
    { id: "rate_or_payment", severity: "P2", pattern: /\b\d{1,2}(\.\d{1,3})?\s?(%|percent)|\bapr\b|\$\s?\d[\d,]*(\.\d+)?\s*(\/|per|a)\s*mo(nth)?\b/i, message: "It names a rate or a payment (Regulation Z). Remove the figure." },
    { id: "best_rate_claim", severity: "P2", pattern: /\b(lowest|best|cheapest|unbeatable)\s+(mortgage\s+)?(rates?|prices?|payments?|deals?)\b/i, message: "It claims the best or lowest rate." },
  ] as readonly Tripwire[],
} as const;

export type CerebroPolicy = typeof CEREBRO_POLICY;

const RANK: Record<Severity, number> = { P1: 1, P2: 2, P3: 3 };

/** The more serious of two severities. */
export function worse(a: Severity | null, b: Severity): Severity {
  return a !== null && RANK[a] <= RANK[b] ? a : b;
}
