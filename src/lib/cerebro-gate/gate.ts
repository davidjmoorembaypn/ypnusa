import { checkMarketingCompliance } from "@/lib/growth/compliance";
import { payloadHashOf } from "./dispatch-token";
import { readingsOf } from "./normalize";
import { CEREBRO_POLICY, worse, type CerebroPolicy, type GateChannel, type Severity } from "./policy";
import { textingHoursDecision } from "./texting-hours";

/**
 * The last check before Cerebro sends or changes anything: allow, hold until later, block, or keep
 * for a person. It runs after the checks the app already has (src/lib/consent.ts,
 * src/lib/compliance), never in place of them, so it can only stop more, not let more through.
 *
 * For a text the order matters, and it stops at the first "no":
 *   1. the STOP list, for every officer at once
 *   2. consent on file
 *   3. the carrier registration (A2P 10DLC)
 *   4. the hour where the person is
 * and then for every channel: the officer's locked license details, the channel's own limits, the
 * wording, and last the AI checker if one is connected.
 *
 * Anything it cannot find out counts as "no": an unreachable STOP list or an unknown time zone
 * holds the text, and an AI checker that fails or is slow keeps the message for a person (P1).
 */

export interface TenantIdentity {
  /** The officer's NMLS ID, digits only. */
  nmlsId?: string;
  companyNmlsId?: string;
  /** Whether the Equal Housing line is on their messages and pages. */
  equalHousing: boolean;
}

export interface GateInput {
  eventId: string;
  /** The loan officer this is sent for. */
  tenantId: string;
  channel: GateChannel;
  /** The full text as it would go out (for schema and crm: a JSON string). */
  body: string;
  /** Who it goes to, for the payload hash only. Never logged or stored. */
  to?: string;
  /** True when the officer read and approved this exact text. Lets P3 wording through, nothing else. */
  approvedByPerson?: boolean;
  tenant: { locked: TenantIdentity; current: TenantIdentity };
  sms?: {
    /** True when the number said STOP to any officer. Throwing means "could not find out". */
    isSuppressed: () => Promise<boolean>;
    consent: "granted" | "opted_out" | "none";
    campaignApproved: boolean;
    /** Every zone the person could be in. */
    timeZones: readonly unknown[] | undefined;
    state?: string;
  };
  gbp?: { action: string; postsThisRun?: number };
  sync?: { kind: "schema" | "feed"; changed: number; removed: number; existing: number };
  crm?: { fields: readonly string[] };
  schema?: {
    /** True only when the reviews are real, verified, and were asked of every client alike. */
    hasVerifiedReviews: boolean;
  };
}

export interface ClassifierVerdict {
  severity: Severity | null;
  reason?: string;
}

/** An AI second opinion. It can hold a message, never release one that a rule above held. */
export type ClassifierHook = (input: { channel: GateChannel; text: string }, signal: AbortSignal) => Promise<ClassifierVerdict>;

export interface GateFinding {
  id: string;
  severity: Severity;
  message: string;
}

export type GateReason =
  | "sms_stopped" | "sms_stop_list_unreachable" | "sms_opted_out" | "sms_no_consent" | "sms_campaign_not_approved"
  | "quiet_hours" | "time_zone_unknown" | "sms_details_missing"
  | "tenant_drift" | "channel_rule" | "wording" | "classifier" | "classifier_unavailable";

interface Decided {
  policyVersion: string;
  payloadHash: string;
}

export type GateDecision = Decided &
  (
    | { outcome: "ALLOWED" }
    /** Will never be right to send as it is. */
    | { outcome: "BLOCKED"; reason: GateReason; message: string }
    /** Can clear by itself. */
    | { outcome: "HELD"; reason: GateReason; message: string; retryAt?: string }
    /** Kept for a person. */
    | { outcome: "QUARANTINED"; reason: GateReason; severity: Severity; message: string; findings: GateFinding[] }
  );

export interface GateDeps {
  now?: Date;
  classifier?: ClassifierHook;
  policy?: CerebroPolicy;
}

/** Every NMLS number written in a text, digits only. */
function nmlsNumbersIn(text: string): string[] {
  return [...text.matchAll(/\bnmls\s*(?:id|no\.?|number|consumer access)?\s*[:#]*\s*(\d{3,12})\b/gi)].map((match) => match[1]);
}

/**
 * Has anything about who the officer is moved away from what is locked in? A wrong license number
 * under someone's name is a legal problem and a sign of a mix-up or a takeover, so it is P1.
 */
export function tenantDrift(input: Pick<GateInput, "tenant" | "body" | "channel" | "schema">): GateFinding[] {
  const { locked, current } = input.tenant;
  const findings: GateFinding[] = [];
  const add = (id: string, message: string) => findings.push({ id, severity: "P1", message });
  if (!/^\d{4,10}$/.test(locked.nmlsId ?? "")) add("nmls_missing", "The officer has no valid NMLS ID on file.");
  else if (current.nmlsId !== locked.nmlsId) add("nmls_changed", "The officer's NMLS ID is not the one on file.");
  if ((current.companyNmlsId ?? "") !== (locked.companyNmlsId ?? "")) add("company_nmls_changed", "The company NMLS ID is not the one on file.");
  if (!current.equalHousing || !locked.equalHousing) add("equal_housing_off", "The Equal Housing line is turned off.");
  const own = new Set([locked.nmlsId, locked.companyNmlsId]);
  if (nmlsNumbersIn(input.body).some((number) => !own.has(number))) add("nmls_other", "It names an NMLS number that is not this officer's.");
  if (input.channel === "schema" && !input.schema?.hasVerifiedReviews && /aggregateRating|ratingValue|reviewCount/i.test(input.body.normalize("NFKC"))) {
    add("unverified_rating", "It adds a star rating that no verified reviews back up.");
  }
  return findings;
}

function channelFindings(input: GateInput, policy: CerebroPolicy): GateFinding[] {
  const findings: GateFinding[] = [];
  const add = (id: string, severity: Severity, message: string) => findings.push({ id, severity, message });
  if (input.channel === "gbp") {
    const action = input.gbp?.action ?? "";
    // The locked list wins over the allowed one, and an action nobody listed waits too.
    if (policy.gbp.quarantineP1.includes(action)) add("gbp_identity_change", "P1", `It would change the business profile's ${action.replace(/_/g, " ")}.`);
    else if (!policy.gbp.allow.includes(action)) add("gbp_unknown_action", "P1", "It is a business profile change nobody has allowed.");
    if ((input.gbp?.postsThisRun ?? 1) > policy.gbp.maxPostsPerRun) add("gbp_too_many_posts", "P2", "Too many posts in one go.");
  }
  if (input.channel === "schema") {
    if (!input.sync) add("sync_size_unknown", "P1", "The size of the change is not known.");
    else {
      const { kind, changed, removed, existing } = input.sync;
      const limit = kind === "schema" ? policy.sync.maxSchemaPagesPerRun : policy.sync.maxFeedItemsPerRun;
      if (!(changed <= limit)) add("sync_too_large", "P2", `It changes ${changed} items at once; the limit is ${limit}.`);
      if (!(removed <= existing * policy.sync.maxRemovedShare)) add("sync_removes_too_much", "P1", "It would remove a large part of what is there.");
    }
  }
  if (input.channel === "crm") {
    const fields = input.crm?.fields ?? [];
    if (fields.length === 0) add("crm_fields_unknown", "P1", "The fields it would send are not known.");
    if (fields.some((field) => policy.crm.forbiddenFields.test(field))) add("crm_forbidden_field", "P1", "It would send a private or protected detail.");
    else if (fields.some((field) => !policy.crm.allowedFields.includes(field))) add("crm_unlisted_field", "P2", "It would send a detail that is not on the list.");
  }
  return findings;
}

/** What the wording trips: the app's own copy checker and the extra patterns, on every reading of the text. */
export function wordingFindings(text: string, policy: CerebroPolicy = CEREBRO_POLICY): GateFinding[] {
  const found = new Map<string, GateFinding>();
  for (const reading of readingsOf(text)) {
    for (const { id, pattern, severity, message } of policy.tripwires) {
      if (!found.has(id) && pattern.test(reading)) found.set(id, { id, severity, message });
    }
    // "social" only turns off the checker's per-channel reminders, which the app adds by itself.
    for (const { id, message } of checkMarketingCompliance(reading, "social").findings) {
      const severity = policy.findingSeverity[id];
      if (severity && !found.has(id)) found.set(id, { id, severity, message });
    }
  }
  return [...found.values()];
}

/** The AI checker's answer, or a P1 finding when it fails, is slow or answers nonsense. */
async function classify(input: GateInput, hook: ClassifierHook | undefined, policy: CerebroPolicy): Promise<GateFinding | null> {
  const unavailable: GateFinding = { id: "classifier_unavailable", severity: "P1", message: "The AI checker did not answer, so a person has to look." };
  if (!hook) return policy.classifier.required ? unavailable : null;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("timeout"));
      }, policy.classifier.timeoutMs);
    });
    const verdict = await Promise.race([hook({ channel: input.channel, text: input.body }, controller.signal), timeout]);
    if (verdict?.severity === null) return null;
    if (verdict?.severity !== "P1" && verdict?.severity !== "P2" && verdict?.severity !== "P3") return unavailable;
    return { id: "classifier", severity: verdict.severity, message: verdict.reason?.slice(0, 200) || "The AI checker wants a person to look." };
  } catch {
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
}

export async function evaluateHardenedGate(input: GateInput, deps: GateDeps = {}): Promise<GateDecision> {
  const policy = deps.policy ?? CEREBRO_POLICY;
  const base: Decided = { policyVersion: policy.version, payloadHash: payloadHashOf(input.channel, input.to ?? "", input.body) };
  const blocked = (reason: GateReason, message: string): GateDecision => ({ ...base, outcome: "BLOCKED", reason, message });
  const held = (reason: GateReason, message: string, retryAt?: string): GateDecision => ({ ...base, outcome: "HELD", reason, message, ...(retryAt ? { retryAt } : {}) });
  const quarantined = (reason: GateReason, findings: GateFinding[]): GateDecision => {
    const severity = findings.reduce<Severity | null>((most, finding) => worse(most, finding.severity), null) as Severity;
    const first = findings.find((finding) => finding.severity === severity) as GateFinding;
    return { ...base, outcome: "QUARANTINED", reason, severity, message: first.message, findings };
  };

  if (input.channel === "sms") {
    if (!input.sms) return held("sms_details_missing", "Consent and location were not checked.");
    let stopped: boolean;
    try {
      stopped = await input.sms.isSuppressed();
    } catch {
      return held("sms_stop_list_unreachable", "The STOP list could not be read, so nothing is sent.");
    }
    if (stopped !== false) return blocked("sms_stopped", "This number replied STOP.");
    if (input.sms.consent === "opted_out") return blocked("sms_opted_out", "They opted out.");
    if (policy.sms.requireRecordedConsent && input.sms.consent !== "granted") return blocked("sms_no_consent", "No text consent on file.");
    if (policy.sms.requireApprovedCampaign && input.sms.campaignApproved !== true) {
      return held("sms_campaign_not_approved", "The carrier registration for texting is not approved yet.");
    }
    const hours = textingHoursDecision(deps.now ?? new Date(), input.sms.timeZones, input.sms.state);
    if (!hours.open) {
      return hours.reason === "quiet_hours"
        ? held("quiet_hours", "Outside texting hours where they are.", hours.retryAt)
        : held("time_zone_unknown", "Their time zone is not known, so nothing is sent.");
    }
  }

  const drift = tenantDrift(input);
  if (drift.length > 0) return quarantined("tenant_drift", drift);
  const channel = channelFindings(input, policy);
  if (channel.length > 0) return quarantined("channel_rule", channel);
  // Page data and CRM fields are not messages: their rules are above.
  if (input.channel === "sms" || input.channel === "email" || input.channel === "gbp") {
    const wording = wordingFindings(input.body, policy).filter((finding) => finding.severity !== "P3" || !input.approvedByPerson);
    if (wording.length > 0) return quarantined("wording", wording);
  }
  const verdict = await classify(input, deps.classifier, policy);
  if (verdict && !(verdict.severity === "P3" && input.approvedByPerson)) {
    return quarantined(verdict.id === "classifier" ? "classifier" : "classifier_unavailable", [verdict]);
  }
  return { ...base, outcome: "ALLOWED" };
}
