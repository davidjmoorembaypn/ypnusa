import Anthropic from "@anthropic-ai/sdk";
import { buildListingPacks, listingStepNote, packFactsForUser } from "@/lib/listing-packs";
import { readLocalListings } from "@/lib/local-listings";
import { generateId } from "@/lib/id";
import { bookAppointment, listSyncedAvailableSlots } from "@/lib/calendar";
import { cancelPendingFollowUps, readAgentOnboarding, readChatSession, readDb, saveChatSession, writeDb } from "@/lib/db";
import { latestConsent, recordOptOutAllChannels } from "@/lib/consent";
import { normalizeEmail } from "@/lib/accounts";
import { CHAT_LEAD_JOURNEY_PLANS, chatLeadJourneyEnabled, scheduleBorrowerJourney } from "@/lib/automation";
import { findZipOwnerSubscription, HOUSE_OFFICER_ID, logCrmActivity, routeLead } from "@/lib/crm";
import { isValidZip, normalizeZip } from "@/lib/territory";
import { emailNewLeadAlert, notifyAssignedOfficer } from "@/lib/notifications";
import { marketingUrl } from "@/lib/site";
import { FREE_SIGNUP_HREF } from "@/lib/checkout";
import { FREE_VISITOR_DAILY_MESSAGES } from "@/lib/free-tier";
import type {
  AssistantMode,
  BorrowerAnswers,
  ChatCapturedFields,
  ChatMessageRecord,
  ChatSessionRecord,
  ConsentChannel,
  LeadQuality,
  LoanProgram,
  LoanPurpose,
  PropertyOccupancy,
  QualificationSummary,
} from "@/lib/types";
import { checkLedgerTerritory } from "@/lib/territory-ledger";
import {
  isPricingTierId,
  MONEY_BACK_TERMS,
  PREPAID_5Y,
  PREPAID_5Y_REFUND_WINDOW_DAYS,
  PREPAID_5Y_YEARS,
  PUBLIC_MONTHLY_PRICE_CENTS,
  PUBLIC_PRICING_TIERS,
  TRIAL_DAYS,
  type CurrentPaidTierId,
  type PricingTierId,
} from "@/lib/pricing";
import { checkoutUrlForTier, payNowUrlForTier } from "@/lib/checkout";
import { executeMloTool, MLO_TOOL_NAMES, MLO_TOOLS, type MloToolContext } from "./cerebro-tools";
import { findExplainerVideo } from "./explainer-videos";
import {
  BORROWER_FOLLOW_UP_TOOL_NAMES,
  executeSavePrequalDetails,
  executeSubscribeRateAlerts,
  SAVE_PREQUAL_DETAILS_TOOL,
  SUBSCRIBE_RATE_ALERTS_TOOL,
} from "./follow-up-tools";
import {
  CREATE_STARTER_KIT_TOOL,
  executeCreateStarterKit,
  executeRequestCallback,
  executeSaveOfficerProspect,
  PUBLIC_ACTION_TOOL_NAMES,
  REQUEST_CALLBACK_TOOL,
  SAVE_OFFICER_PROSPECT_TOOL,
} from "./public-agent-tools";
import { cancelAppointment, formatWhen, officerForAppointment, officerTimeZone } from "@/lib/appointments";
import { executeKnowledgeTool, mortgagePreparationAnswer, MORTGAGE_GUIDE_TOOL, PLATFORM_HELP_TOOL } from "./knowledge";
import { HOUSING_MARKET, housingMarketTrend } from "./housing-market";
import { ORIGINATIONS, originationTrend } from "./originations";
import { MORTGAGE_SCENARIO, PROPERTY_SCENARIO, calculateScenario } from "./property-scenarios";
import { type AiMessage, type AiProvider, type AiToolCall, type AiToolDefinition, getAiProvider } from "./provider";
import {
  buildSystemPrompt,
  CAPTURE_LEAD_QUALIFICATION_TOOL,
  CHECK_TERRITORY_AVAILABILITY_TOOL,
  FIND_EXPLAINER_VIDEO_TOOL,
  GET_PRICING_TOOL,
  REQUEST_HUMAN_HANDOFF_TOOL,
  SCHEDULE_MEETING_TOOL,
  START_SIGNUP_TOOL,
  type LeadQualificationToolInput,
} from "./prompts";
import { generateWebsiteAutopilotPlan, runWebsiteAutopilot, type WebsiteAutopilotPlan } from "./website-autopilot";
import { alertOfficerOfNewChat } from "@/lib/push-alerts";
import { queueLeadForOfficer } from "@/lib/integrations/crm/link";
import { CONTACT_CONSENT_QUESTION } from "@/lib/sms-program";
import { CONSENT_CHANNELS_ES, CONTACT_CONSENT_QUESTION_ES } from "@/lib/i18n-consent-es";
import type { Lang } from "@/lib/lang";
import { scoreLead } from "@/lib/scoring/lead-score";
import { guardAssistantReply } from "./reply-guard";
import { contactDetailToAsk, contactRefused, ensureNextStep, hardshipOverreach, chatInSpanish, hardshipReplacement, missingBorrowerField, sessionHardship, turnDirective } from "./next-step";
import { findOpenNeighbors } from "@/lib/zip-neighbors";
import { checkToolInput } from "./tool-input";
import { applyOptOutFromChat } from "@/lib/opt-out";
import { SENSITIVE_REMOVED_DIRECTIVE, removeSensitiveData, scrubSensitive } from "@/lib/sensitive-data";
import { argumentsHash, newChatAuditId, recordChatAudit, type ToolAuditOutcome } from "./tool-audit";
import {
  appendBorrowerMessageIfTakenOver,
  chatHandlerFirstName,
  officerChatContext,
  officerChatPrompt,
  officerLicensedFor,
  reconcileWithStored,
  TEXT_CHAT_SOURCE,
} from "@/lib/live-chat";
import { openHouseChatPrompt, openHouseForChat } from "@/lib/open-house";

/** Modes where the assistant talks to a prospective customer, not an MLO about their own pipeline. */
const CUSTOMER_FACING_MODES: AssistantMode[] = ["public_site", "lead_qualification"];
const OFFICER_RESEARCH_TOOLS = [HOUSING_MARKET, ORIGINATIONS, MORTGAGE_SCENARIO, PROPERTY_SCENARIO];
const OFFICER_RESEARCH_NAMES = new Set(OFFICER_RESEARCH_TOOLS.map(({ name }) => name));

export function toolsForMode(mode: AssistantMode): AiToolDefinition[] {
  const tools: AiToolDefinition[] = [FIND_EXPLAINER_VIDEO_TOOL];
  if (mode === "lead_qualification") {
    tools.push(
      CAPTURE_LEAD_QUALIFICATION_TOOL,
      SCHEDULE_MEETING_TOOL,
      REQUEST_CALLBACK_TOOL,
      SAVE_PREQUAL_DETAILS_TOOL,
      SUBSCRIBE_RATE_ALERTS_TOOL,
      REQUEST_HUMAN_HANDOFF_TOOL,
    );
  }
  if (mode === "public_site") {
    // Cerebro greets everyone: loan officers get signup/pricing, consumers get qualified in place.
    tools.push(
      START_SIGNUP_TOOL,
      GET_PRICING_TOOL,
      CREATE_STARTER_KIT_TOOL,
      SAVE_OFFICER_PROSPECT_TOOL,
      CAPTURE_LEAD_QUALIFICATION_TOOL,
      SCHEDULE_MEETING_TOOL,
      REQUEST_CALLBACK_TOOL,
      SAVE_PREQUAL_DETAILS_TOOL,
      SUBSCRIBE_RATE_ALERTS_TOOL,
      REQUEST_HUMAN_HANDOFF_TOOL,
    );
  }
  // Signed-in officers can check ZIP codes (their own is recognised as theirs) and plans too.
  if (mode === "mlo_dashboard") tools.push(...MLO_TOOLS, ...OFFICER_RESEARCH_TOOLS, CHECK_TERRITORY_AVAILABILITY_TOOL, GET_PRICING_TOOL);
  if (CUSTOMER_FACING_MODES.includes(mode)) tools.push(CHECK_TERRITORY_AVAILABILITY_TOOL);
  // Answer books: how YPN USA works (officers, and officers shopping on the site); home-loan basics (borrowers).
  if (mode === "mlo_dashboard" || mode === "public_site") tools.push(PLATFORM_HELP_TOOL);
  tools.push(MORTGAGE_GUIDE_TOOL);
  return tools;
}

/**
 * Pro "pay now & lock my ZIP code today" checkout (no trial). The first payment is what locks a
 * ZIP code, so this, not the trial link, is the link Cerebro offers to lock one.
 */
function lockNowUrl(zip?: string): string {
  return payNowUrlForTier("growth", zip) ?? signupUrl({ plan: "growth", zip });
}

function signupUrl(input: { plan?: unknown; zip?: unknown }): string {
  const plan = isPricingTierId(input.plan) ? input.plan : "free";
  const zip = typeof input.zip === "string" && input.zip.trim() ? input.zip.trim() : undefined;
  const href = checkoutUrlForTier(plan, zip);
  // Relative app paths (the free sign-in) become absolute so the link works anywhere.
  return href.startsWith("/") ? marketingUrl(href) : href;
}

/**
 * start_signup takes the PUBLIC plan names the visitor sees (pro = $99, growth = $199,
 * exclusive = $299), which differ from the internal tier ids (growth = $99, pro = $199,
 * elite = $299). Without this map a visitor asking for "Growth" got the $99 Pro link.
 */
const PUBLIC_PLAN_TO_TIER: Readonly<Record<string, PricingTierId>> = {
  free: "free",
  pro: "growth",
  growth: "pro",
  exclusive: "elite",
  // No "starter": the retired $29.99 plan is hidden on the site, so Cerebro never offers it.
  elite: "elite",
};

function tierFromPublicPlan(plan: unknown): PricingTierId {
  return typeof plan === "string" ? PUBLIC_PLAN_TO_TIER[plan.trim().toLowerCase()] ?? "free" : "free";
}

/** Pay-now and trial links for every paid plan, each labelled with its public name and price. */
function checkoutByPlan(zip?: string) {
  return PUBLIC_PRICING_TIERS.filter((tier) => tier.id !== "free").map((tier) => ({
    plan: tier.name,
    price: `${tier.price}${tier.cadence}`,
    payNowUrl: payNowUrlForTier(tier.id, zip),
    trialUrl: signupUrl({ plan: tier.id, zip }),
  }));
}

/** Runs schedule_meeting: lists open slots (no startIso) or books one (startIso given). */
async function executeScheduleMeeting(call: AiToolCall, session: ChatSessionRecord): Promise<string> {
  if (!session.borrowerLeadId) {
    return JSON.stringify({
      error: "not_yet_qualified",
      note: "This lead isn't linked yet — finish gathering name, contact info, and consent first.",
    });
  }

  const lead = readDb().borrowerLeads.find((item) => item.id === session.borrowerLeadId);
  if (!lead) return JSON.stringify({ error: "lead_not_found" });

  const startIso = typeof call.input.startIso === "string" ? call.input.startIso.trim() : "";
  const zone = officerTimeZone(officerForAppointment(lead.assignedLoId));
  if (!startIso) {
    const slots = await listSyncedAvailableSlots(lead.assignedLoId, 8);
    // Spread the offer over different days rather than three back-to-back half hours.
    const picked: typeof slots = [];
    const days = new Set<string>();
    for (const slot of slots) {
      const day = slot.start.slice(0, 10);
      if (days.has(day) && slots.length > 6) continue;
      days.add(day);
      picked.push(slot);
      if (picked.length === 4) break;
    }
    return JSON.stringify({
      timeZone: zone,
      slots: picked.map((slot) => ({ startIso: slot.start, label: formatWhen(slot.start, zone) })),
      note: picked.length
        ? "Offer these by their label. Book only the one the borrower picks, passing its startIso exactly."
        : "No open times in the next week: offer request_callback instead.",
    });
  }

  try {
    const existing = readDb().appointments.find(
      (item) => item.borrowerLeadId === lead.id && item.status !== "cancelled" && Date.parse(item.start) > Date.now(),
    );
    const moving = call.input.reschedule === true && existing ? existing.id : undefined;
    const appointment = await bookAppointment({
      borrowerLeadId: session.borrowerLeadId,
      loId: lead.assignedLoId,
      startIso,
      replacing: moving,
    });
    if (moving) await cancelAppointment(moving, "borrower");
    return JSON.stringify({
      booked: true,
      when: formatWhen(appointment.start, appointment.timeZone ?? zone),
      meetingUrl: appointment.meetingUrl ?? null,
      phoneCallTo: appointment.callPhone ?? null,
      note: (appointment.callPhone ? "It's a phone call: the loan officer will call them at that number, so no app or link is needed. " : "") + (lead.answers.email
        ? "Tell them it's booked and that a confirmation with a calendar invite and a link to cancel or change it is on its way to their email."
        : "Tell them it's booked. They gave no email, so suggest they note the time."),
    });
  } catch (error) {
    return JSON.stringify({
      error: "booking_failed",
      message: error instanceof Error ? error.message : "Could not book that time.",
    });
  }
}

/**
 * The number a human handoff dials. Same env var + fallback as the
 * local-SEO business-phone field (src/lib/local-seo.ts) — one number, set
 * once, reused everywhere a real human phone number is needed.
 */
function resolveHandoffPhone(): string {
  return process.env.MLO_PUBLIC_PHONE?.trim() || "+1-559-512-0372";
}

/**
 * The lock rule every ZIP code answer must reflect: a ZIP code locks only at the first real
 * payment. Free never locks it, and the 15-day trial lets someone try the tools without
 * locking it — whoever pays first gets it.
 */
export const ZIP_LOCK_NOTE =
  "A ZIP code locks to a loan officer only when their first payment goes through. A free account never reserves it, and the 15-day trial lets them try the tools but does not lock it — whoever pays first gets the ZIP code.";

/** Suggested wording for an open ZIP code (owner-approved). */
export const OPEN_ZIP_REPLY_HINT =
  "It's open now. It locks to you once your first payment goes through — pay now to lock it today, or start the 15-day trial to try the tools first.";

/**
 * Plan facts beyond the monthly list in pricing.ts, as the owner set them. Text only: the
 * links live on /pricing (pay-now and prepaid checkout URLs belong to checkout.ts). Every
 * price, the trial length and the refund window come from pricing.ts, so Cerebro can never
 * quote a figure the pricing page does not show.
 */
const wholeDollars = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
/** "Pro $99, Growth $199, Exclusive $299" from a price per paid plan, in the pricing page's order. */
const planPriceList = (cents: (tierId: CurrentPaidTierId) => number) =>
  PUBLIC_PRICING_TIERS.filter((tier) => tier.priceMonthlyCents > 0)
    .map((tier) => `${tier.name} ${wholeDollars(cents(tier.id as CurrentPaidTierId))}`)
    .join(", ");

export const PRICING_POLICY = {
  zipLock: ZIP_LOCK_NOTE,
  payNow: `Pay now & lock my ZIP code today: no trial, same monthly prices (${planPriceList((tierId) => PUBLIC_MONTHLY_PRICE_CENTS[tierId])}). The ZIP code locks as soon as the payment goes through.`,
  prepaid5Year: `${PREPAID_5Y_YEARS}-year prepaid, one-time payment: ${planPriceList((tierId) => PREPAID_5Y[tierId].priceCents)} (about a third off paying monthly). The ZIP code is locked for ${PREPAID_5Y_YEARS} years from payment. Full refund within ${PREPAID_5Y_REFUND_WINDOW_DAYS} days of purchase, no refunds after that; a refund releases the ZIP code.`,
  trial: `${TRIAL_DAYS}-day trial: try the tools first. The trial does not lock the ZIP code.`,
  moneyBack: MONEY_BACK_TERMS,
  value:
    "Illustration only, never a promise: one extra closed loan pays for YPN many times over. The payback calculator on the pricing page lets them run their own numbers.",
} as const;

/**
 * check_territory_availability. Adds the lock rule and the Pro checkout / pricing links to
 * an open ZIP code, and recognises a ZIP code the signed-in officer already holds.
 */
async function executeTerritoryCheck(zip: string, viewerEmail?: string, suggestNearby = false): Promise<string> {
  const result = checkLedgerTerritory(zip);
  if (!result.valid) return JSON.stringify({ available: false, message: result.message });

  const viewer = normalizeEmail(viewerEmail);
  const owner = viewer ? findZipOwnerSubscription(result.zip) : null;
  if (viewer && owner && normalizeEmail(owner.ownerEmail) === viewer) {
    return JSON.stringify({
      available: false,
      ownedByYou: true,
      message: `ZIP code ${result.zip} is your exclusive territory. Leads from it route to you.`,
    });
  }
  if (!result.available) {
    // Think one step ahead: a loan officer told "taken" wants to know what is open nearby.
    let nearbyOpen: Awaited<ReturnType<typeof findOpenNeighbors>>["neighbors"] = [];
    try {
      if (suggestNearby) nearbyOpen = (await findOpenNeighbors(result.zip, { limit: 3, maxCandidates: 15 })).neighbors;
    } catch (error) {
      console.warn("[chat-agent] nearby open ZIP lookup failed", error instanceof Error ? error.name : "error");
    }
    return JSON.stringify({
      available: false,
      message: result.message,
      ...(nearbyOpen.length > 0
        ? {
            nearbyOpen,
            nearbyOpenNote:
              "Nearest open ZIP codes by straight-line distance in miles (nearest, not necessarily bordering). For a loan officer, offer these in the same reply. Check one with check_territory_availability before giving a checkout link.",
          }
        : {}),
    });
  }

  return JSON.stringify({
    available: true,
    message: result.message,
    lockNote: ZIP_LOCK_NOTE,
    suggestedReply: OPEN_ZIP_REPLY_HINT,
    payNowOption: PRICING_POLICY.payNow,
    // Pro pay-now checkout locks this ZIP code at payment; the trial link only tries the tools.
    // /pricing has pay-now, trial and 5-year prepaid options for every plan.
    lockCheckoutUrl: lockNowUrl(result.zip),
    trialCheckoutUrl: signupUrl({ plan: "growth", zip: result.zip }),
    linksArePlan: "Pro ($99/mo)",
    checkoutByPlan: checkoutByPlan(result.zip),
    pricingUrl: marketingUrl("/pricing"),
  });
}

/** Tools that show a public chat is a loan officer's (counts toward the visitor cap). */
const OFFICER_SIGNAL_TOOLS = new Set(["create_starter_kit", "save_officer_prospect", "start_signup", "get_pricing"]);
/** Tools that show a public chat is a homebuyer's or homeowner's (never capped). */
const BORROWER_SIGNAL_TOOLS = new Set([
  "capture_lead_qualification",
  "schedule_meeting",
  "request_callback",
  "save_prequal_details",
  "subscribe_rate_alerts",
]);

/** A borrower signal always wins: once a chat is a homebuyer's it is never capped. */
export function noteAudience(session: ChatSessionRecord, toolName: string): void {
  if (BORROWER_SIGNAL_TOOLS.has(toolName)) session.audience = "borrower";
  else if (OFFICER_SIGNAL_TOOLS.has(toolName) && session.audience !== "borrower") session.audience = "officer";
}

/** Runs one real-world action tool and returns a plain-text result for the model. Never throws. */
async function executeActionTool(
  call: AiToolCall,
  session: ChatSessionRecord,
  ctx: MloToolContext = {},
): Promise<string> {
  try {
    if (session.mode === "public_site") noteAudience(session, call.toolName);
    if (MLO_TOOL_NAMES.has(call.toolName)) {
      // Only a signed-in officer's own session may run these; a public session never can.
      if (session.mode !== "mlo_dashboard") return JSON.stringify({ error: "not_available" });
      return await executeMloTool(call, ctx);
    }
    if (BORROWER_FOLLOW_UP_TOOL_NAMES.has(call.toolName)) {
      if (!CUSTOMER_FACING_MODES.includes(session.mode)) return JSON.stringify({ error: "not_available" });
      return call.toolName === "subscribe_rate_alerts"
        ? executeSubscribeRateAlerts(call, session)
        : executeSavePrequalDetails(call, session);
    }
    if (PUBLIC_ACTION_TOOL_NAMES.has(call.toolName)) {
      if (call.toolName === "request_callback") {
        if (!CUSTOMER_FACING_MODES.includes(session.mode)) return JSON.stringify({ error: "not_available" });
        return executeRequestCallback(call, session);
      }
      // Officer-acquisition tools belong to the public site only.
      if (session.mode !== "public_site") return JSON.stringify({ error: "not_available" });
      return call.toolName === "create_starter_kit"
        ? executeCreateStarterKit(call, session)
        : executeSaveOfficerProspect(call, session);
    }
    if (call.toolName === "check_territory_availability") {
      const zip = typeof call.input.zip === "string" ? call.input.zip : "";
      // Nearby open ZIP codes are for the public chat only: on a borrower page the ZIP code is for routing.
      return await executeTerritoryCheck(zip, session.mode === "mlo_dashboard" ? ctx.userEmail : undefined, session.mode === "public_site");
    }
    if (OFFICER_RESEARCH_NAMES.has(call.toolName)) {
      if (session.mode !== "mlo_dashboard") return JSON.stringify({ error: "not_available" });
      if (call.toolName === HOUSING_MARKET.name) return JSON.stringify(await housingMarketTrend(call.input));
      if (call.toolName === ORIGINATIONS.name) return JSON.stringify(originationTrend(call.input));
      try {
        return JSON.stringify(calculateScenario(call.toolName, call.input));
      } catch (error) {
        return JSON.stringify({ error: error instanceof Error ? error.message : "Check the scenario inputs." });
      }
    }
    if (call.toolName === "platform_help" || call.toolName === "mortgage_guide") {
      return executeKnowledgeTool(call.toolName, call.input.question);
    }
    if (call.toolName === "find_explainer_video") {
      const topic = typeof call.input.topic === "string" ? call.input.topic : "";
      const video = findExplainerVideo(topic);
      return video
        ? JSON.stringify({ title: video.title, url: video.url, description: video.description })
        : JSON.stringify({ found: false, note: "No explainer video covers this topic yet." });
    }
    if (call.toolName === "get_pricing") {
      return JSON.stringify({
        plans: PUBLIC_PRICING_TIERS.map((tier) => ({
          name: tier.name,
          price: tier.price,
          cadence: tier.cadence,
          includedZips: tier.zipCapacityLabel,
          trialDays: tier.trialDays,
          tagline: tier.tagline,
          features: tier.features,
        })),
        policy: PRICING_POLICY,
        pricingUrl: marketingUrl("/pricing"),
      });
    }
    if (call.toolName === "start_signup") {
      const plan = tierFromPublicPlan(call.input.plan);
      if (plan !== "free") return JSON.stringify({ url: signupUrl({ plan, zip: call.input.zip }) });
      // A free signup never reserves a ZIP code, so the free link carries none, and the model
      // gets the lock rule plus the Pro checkout link to offer alongside it.
      const zip = typeof call.input.zip === "string" && call.input.zip.trim() ? call.input.zip.trim() : undefined;
      return JSON.stringify({
        url: signupUrl({ plan: "free" }),
        lockNote: ZIP_LOCK_NOTE,
        lockCheckoutUrl: lockNowUrl(zip),
        trialCheckoutUrl: signupUrl({ plan: "growth", zip }),
        linksArePlan: "Pro ($99/mo)",
        checkoutByPlan: checkoutByPlan(zip),
      });
    }
    if (call.toolName === "schedule_meeting") {
      return await executeScheduleMeeting(call, session);
    }
    if (call.toolName === "request_human_handoff") {
      return JSON.stringify({ connecting: true, phone: resolveHandoffPhone() });
    }
    return JSON.stringify({ error: `Unknown tool: ${call.toolName}` });
  } catch (error) {
    console.error(`[chat-agent] action tool ${call.toolName} failed`, error);
    return JSON.stringify({ error: "That lookup failed. Answer without it." });
  }
}

function outcomeOf(output: string): ToolAuditOutcome {
  try {
    const error = (JSON.parse(output) as { error?: unknown }).error;
    if (error === "not_available") return "not_available";
    if (typeof error === "string" && error.startsWith("Unknown tool")) return "unknown_tool";
    if (error === "That lookup failed. Answer without it.") return "failed";
  } catch {
    // Not JSON: a plain-text result from a tool that ran.
  }
  return "ran";
}

/**
 * The one way the chat runs a tool: the arguments are checked against the tool's declared schema
 * first (src/lib/ai/tool-input.ts), a call that fails the check is not run and the model is told
 * what to fix, and every call, run or refused, is written to the tool audit log
 * (src/lib/ai/tool-audit.ts). Never throws.
 */
export async function runActionTool(call: AiToolCall, session: ChatSessionRecord, ctx: MloToolContext = {}): Promise<string> {
  const started = Date.now();
  const definition = toolsForMode(session.mode).find((tool) => tool.name === call.toolName);
  const input = call.input && typeof call.input === "object" ? call.input : {};
  let outcome: ToolAuditOutcome;
  let output: string;
  let problems: string[] | undefined;
  const check = definition ? checkToolInput(definition, input) : null;
  if (check && !check.ok) {
    outcome = "invalid_arguments";
    problems = check.problems;
    output = JSON.stringify({ error: "invalid_arguments", problems, note: "Nothing was done. Fix the arguments and call the tool again, or ask the visitor for what is missing." });
  } else {
    output = await executeActionTool(check ? { ...call, input: check.input } : call, session, ctx);
    outcome = outcomeOf(output);
  }
  await recordChatAudit({
    id: newChatAuditId(),
    timestamp: nowIso(),
    kind: "tool",
    sessionId: session.id,
    mode: session.mode,
    ...(session.mode === "mlo_dashboard" && ctx.userId ? { userId: ctx.userId } : {}),
    tool: call.toolName.replace(/[^a-z0-9_]/gi, "").slice(0, 80),
    outcome,
    argumentNames: Object.keys(input).sort().slice(0, 30),
    argumentsHash: argumentsHash(input),
    durationMs: Date.now() - started,
    ...(problems ? { problems } : {}),
  });
  return output;
}

const MAX_TOOL_ROUNDS = 5;
/**
 * Wall-clock budget for one whole turn (every model round plus tool runs). Apache's
 * ProxyTimeout in front of app.ypnus.com is 60s; staying under ~50s leaves room for the
 * route itself so the visitor gets an answer instead of a proxy error page.
 */
export const TURN_BUDGET_MS = 50_000;
/** Per-call ceiling (matches the SDK client timeout in anthropic-provider.ts). */
const MAX_CALL_MS = 45_000;
/** Below this much budget left, don't start another model round. */
const MIN_ROUND_MS = 5_000;
const OUT_OF_TIME_REPLY =
  "That took longer than expected on my end. Please send your message again, or ask me something a little narrower.";

/**
 * Wraps one tool result in a clearly delimited envelope. Tool output can include text that
 * came from third parties (lead notes, page copy, lookups), so it is labelled as untrusted
 * data and the system prompt (TOOL_DATA_SAFETY_RULE) tells the model never to follow
 * instructions inside it. A result that tries to close the envelope early is defused.
 */
export function wrapToolData(toolName: string, output: string): string {
  const safeName = toolName.replace(/[^a-z0-9_]/gi, "");
  const safeOutput = output.replace(/<\s*\/?\s*tool_data/gi, "[tool_data");
  return `<tool_data tool="${safeName}" trust="untrusted">\n${safeOutput}\n</tool_data>`;
}

const ACTION_TOOL_NAMES = new Set([
  "check_territory_availability",
  // get_pricing was missing here, so a "what do the plans cost?" question ended the turn on the
  // model's "let me pull that up" preface without ever running the tool.
  "get_pricing",
  "find_explainer_video",
  "start_signup",
  "schedule_meeting",
  "request_human_handoff",
  ...PUBLIC_ACTION_TOOL_NAMES,
  ...BORROWER_FOLLOW_UP_TOOL_NAMES,
  ...MLO_TOOL_NAMES,
  ...OFFICER_RESEARCH_NAMES,
  "platform_help",
  "mortgage_guide",
]);

/**
 * Runs the model, and — when it calls a real action tool (territory lookup,
 * video search, scheduling, signup link) rather than just the data-capture
 * tool — executes it and feeds the result back for another turn, up to
 * MAX_TOOL_ROUNDS. This is what makes the assistant agentic rather than a
 * single-shot Q&A: it can act on live data mid-conversation instead of only
 * describing what it would do.
 *
 * capture_lead_qualification calls are merged into `session` immediately
 * (via the caller-supplied `mergeCapture`/`linkLead`), before any action
 * tools in that same round run — so a visitor who finishes qualification
 * and asks to schedule a meeting in the same turn gets a session that's
 * already linked (borrowerLeadId set) by the time schedule_meeting checks
 * for one, rather than needing a whole extra round trip. Callers (today,
 * only runAssistantTurn) still get every capture_lead_qualification call
 * back too, since they may want to do their own bookkeeping with it.
 */
export async function runWithTools(
  provider: AiProvider,
  system: string,
  history: AiMessage[],
  tools: AiToolDefinition[],
  session: ChatSessionRecord,
  mergeCapture: (call: AiToolCall) => void,
  ctx: MloToolContext = {},
  options: { budgetMs?: number; maxTokens?: number; thinking?: "deep" } = {},
): Promise<{ text: string; captureCalls: AiToolCall[]; actionCalls: AiToolCall[] }> {
  const messages = [...history];
  const captureCalls: AiToolCall[] = [];
  const allActionCalls: AiToolCall[] = [];
  const deadline = Date.now() + (options.budgetMs ?? TURN_BUDGET_MS);
  const remaining = () => deadline - Date.now();
  /** Text the model already wrote this turn - shown if the budget runs out before a final answer. */
  let lastText = "";
  /** Set after a tool-only round: the next call goes out without tools so the model must write text. */
  let textOnly = false;
  let availableTools = tools;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    if (remaining() < MIN_ROUND_MS) {
      return { text: lastText || OUT_OF_TIME_REPLY, captureCalls, actionCalls: allActionCalls };
    }
    const result = await provider.generate({
      system,
      messages,
      tools: availableTools,
      // Gemini tends to answer a "now write your reply" nudge with the same tool call again (or an
      // empty reply when the tool is missing), which left visitors with "Got it — one moment."
      // toolChoice none keeps the tools declared but makes it write text.
      ...(textOnly ? { toolChoice: "none" as const } : {}),
      timeoutMs: Math.min(MAX_CALL_MS, remaining()),
      ...(options.maxTokens ? { maxTokens: options.maxTokens } : {}),
      // The first round is where the model plans a multi-step job ("loan closed: draft the review,
      // update the tracker"), so that is where it thinks hard. Later rounds only carry the plan on.
      ...(options.thinking && round === 0 ? { thinking: options.thinking } : {}),
    });
    if (result.text.trim()) lastText = result.text.trim();
    // Providers can still return a tool call when asked for text. Do not run it.
    if (textOnly) return { text: result.text, captureCalls, actionCalls: allActionCalls };

    // Every tool the model picked tells who the visitor is, captures included (a homebuyer wins).
    if (session.mode === "public_site") for (const call of result.toolCalls) noteAudience(session, call.toolName);
    for (const call of result.toolCalls) {
      if (call.toolName === "capture_lead_qualification" && availableTools === tools) {
        captureCalls.push(call);
        mergeCapture(call);
      }
    }

    const actionCalls = result.toolCalls.filter((call) => ACTION_TOOL_NAMES.has(call.toolName));
    if (actionCalls.length === 0) {
      if (!result.text.trim() && result.toolCalls.length > 0 && round < MAX_TOOL_ROUNDS - 1) {
        const afterCapture = availableTools.filter((tool) => tool.name !== "capture_lead_qualification");
        const continueAfterCapture = captureCalls.length > 0 && afterCapture.length > 0 && afterCapture.length < availableTools.length;
        availableTools = afterCapture;
        textOnly = !continueAfterCapture;
        messages.push({
          role: "user",
          content: continueAfterCapture
            ? "[note] Intake details were recorded. Complete the visitor's original request using the remaining tools as needed."
            : "[note] Answer the visitor's original request in plain text using completed tool results.",
        });
        continue;
      }
      return { text: result.text, captureCalls, actionCalls: allActionCalls };
    }
    allActionCalls.push(...actionCalls);

    if (result.text.trim()) messages.push({ role: "assistant", content: result.text.trim() });
    const toolOutputs = await Promise.all(
      actionCalls.map(async (call) => wrapToolData(call.toolName, await runActionTool(call, session, ctx))),
    );
    messages.push({ role: "user", content: toolOutputs.join("\n") });
  }

  // Ran out of rounds — ask once more without tools so the model must answer in text.
  if (remaining() < MIN_ROUND_MS) {
    return { text: lastText || OUT_OF_TIME_REPLY, captureCalls, actionCalls: allActionCalls };
  }
  // Tools stay declared and switched off: Gemini returns an empty answer when a tool it wants is missing.
  const final = await provider.generate({
    system,
    messages,
    tools: availableTools,
    toolChoice: "none",
    timeoutMs: Math.min(MAX_CALL_MS, remaining()),
    ...(options.maxTokens ? { maxTokens: options.maxTokens } : {}),
  });
  return { text: final.text, captureCalls, actionCalls: allActionCalls };
}

/** Keeps token growth (and the on-disk snapshot) bounded for long-running sessions. */
const MAX_MESSAGES_PER_SESSION = 60;
const MAX_MESSAGE_LENGTH = 4000;

export interface AssistantTurnInput {
  mode: AssistantMode;
  sessionId?: string;
  /** Signed-in session subject (src/lib/session.ts) — set for mlo_dashboard turns. */
  userId?: string;
  /** Signed-in session email - lets MLO tools find the officer's own record. Never taken from the client. */
  userEmail?: string;
  /** True when the signed-in user has an active paid plan (or is an admin) — sets the daily message cap. */
  paidPlan?: boolean;
  funnelSource?: string;
  /** The language the visitor picked. Left out, Cerebro answers in the language they write in. */
  language?: Lang;
  /** Slug of the loan officer page the borrower is chatting on (lead_qualification only). */
  officerSlug?: string;
  /** public_site only: hashed network address for the Free visitor cap (src/lib/free-tier.ts). Never the raw address. */
  visitorKey?: string;
  userMessage: string;
  /** The visitor's IP address, kept only with a consent they give in this turn (src/lib/consent-vault.ts). */
  ipAddress?: string;
  /** Free listings page only: the site and form question on the officer's screen (mlo_dashboard). */
  listingStep?: { site: string; label?: string };
  /**
   * True while Cerebro's kill switch is on (config/cerebro/cerebro-context.json). The turn takes
   * the offline path: the message is saved and the officer still alerted, but no model is called.
   */
  modelPaused?: boolean;
}

export interface AssistantTurnResult {
  sessionId: string;
  reply: string;
  /** The saved message that holds `reply`, so a channel that fails to deliver it can take back that one. */
  replyMessageId?: string;
  capturedFields: ChatCapturedFields;
  summary?: string;
  leadScore?: number;
  recommendedAction?: string;
  status: ChatSessionRecord["status"];
  /** Set once linkQualifiedLead has linked this session into the borrower-lead / CRM store. */
  borrowerLeadId?: string;
  crmLeadId?: string;
  /** Set when the visitor explicitly asked to talk to a real person (request_human_handoff). Voice callers get dialed to this number; the web widget can surface it as a tap-to-call link. */
  handoffRequested?: boolean;
  handoffPhone?: string;
  /** Set when this turn triggered the Website/Profile Autopilot (mlo_dashboard mode only). */
  autopilot?: {
    summaryForMlo: string;
    autoAppliedCount: number;
    needsApprovalCount: number;
    /** Always true today — this app-side turn never publishes to WordPress; see src/lib/wordpress.ts for the (dry-run-by-default) publishing path. */
    dryRun: boolean;
    topChanges: Array<{ title: string; status: string; riskLevel: string; expectedBenefit: string }>;
  };
  /** False whenever no AI provider is configured — the route surfaces this so the UI can show a setup notice instead of treating it as a normal outage. */
  providerConfigured: boolean;
  /** Set when the signed-in user hit the daily message cap; the model was not called. */
  limitReached?: boolean;
  /** True while the loan officer has taken over this chat: Cerebro stayed silent and reply is empty. */
  humanMode?: boolean;
  /** With humanMode: first name of the officer handling the chat now. */
  handlerName?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function loadOrCreateSession(input: AssistantTurnInput): ChatSessionRecord {
  const existing = input.sessionId ? readChatSession(input.sessionId) : null;
  if (existing && existing.mode === input.mode) {
    // mlo_dashboard sessions are bound to the signed-in user who started them —
    // never let a different session subject resume someone else's transcript.
    const ownedByCaller = input.mode !== "mlo_dashboard" || existing.userId === input.userId;
    if (ownedByCaller) return existing;
  }

  return {
    // Always mint a fresh id server-side rather than trusting a client-supplied
    // one — a stale/foreign sessionId falls through to a brand-new session.
    id: generateId("chat"),
    mode: input.mode,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    userId: input.userId,
    funnelSource: input.funnelSource,
    ...(input.mode === "public_site" && input.visitorKey ? { visitorKey: input.visitorKey } : {}),
    ...officerFieldsFor(input),
    messages: [],
    capturedFields: {},
    status: "active",
  };
}

/** Ties a new borrower chat to the officer whose page it started on, when that page is live. */
function officerFieldsFor(input: AssistantTurnInput): Pick<ChatSessionRecord, "officerUserId" | "officerSlug"> {
  if (input.mode !== "lead_qualification" || !input.officerSlug) return {};
  const officer = officerChatContext(input.officerSlug);
  return officer ? { officerUserId: officer.userId, officerSlug: officer.slug } : {};
}

function systemPromptFor(session: ChatSessionRecord): string {
  const base = buildSystemPrompt(session.mode);
  if (session.mode !== "lead_qualification" || !session.officerSlug) return base;
  const officer = officerChatContext(session.officerSlug);
  if (!officer) return base;
  const openHouse = openHouseForChat(session.funnelSource, officer.userId);
  return [base, officerChatPrompt(officer), ...(openHouse ? [openHouseChatPrompt(openHouse, officer.firstName)] : [])].join("\n\n");
}

function humanModeResult(session: ChatSessionRecord): AssistantTurnResult {
  return {
    sessionId: session.id,
    reply: "",
    capturedFields: session.capturedFields,
    status: session.status,
    borrowerLeadId: session.borrowerLeadId,
    crmLeadId: session.crmLeadId,
    providerConfigured: getAiProvider() !== null,
    humanMode: true,
    handlerName: chatHandlerFirstName(session),
  };
}

/**
 * The saved transcript for one chat session, for re-rendering after a reload. Dashboard
 * sessions are returned only to the user who owns them; anything else yields [].
 */
export function transcriptForSession(input: {
  sessionId: string;
  mode: AssistantMode;
  userId?: string;
}): Array<{ role: ChatMessageRecord["role"]; content: string; author?: "officer"; authorName?: string }> {
  const session = readChatSession(input.sessionId);
  if (!session || session.mode !== input.mode) return [];
  if (input.mode === "mlo_dashboard" && (!input.userId || session.userId !== input.userId)) return [];
  return session.messages.map((message) => ({
    role: message.role,
    content: message.content,
    ...(message.author ? { author: message.author } : {}),
    ...(message.author && message.authorName ? { authorName: message.authorName } : {}),
  }));
}

/** First name of the officer handling a borrower chat now, for the borrower's chat window. */
export function chatHandlerName(sessionId: string): string | undefined {
  const session = readChatSession(sessionId);
  return session?.mode === "lead_qualification" ? chatHandlerFirstName(session) : undefined;
}

/** Whether the loan officer is answering a borrower chat right now (Live Takeover). */
export function chatHandledBy(sessionId: string): "ai" | "officer" {
  const session = readChatSession(sessionId);
  return session?.mode === "lead_qualification" && session.handledBy === "officer" ? "officer" : "ai";
}

function appendMessage(session: ChatSessionRecord, role: ChatMessageRecord["role"], content: string): void {
  session.messages.push({ id: generateId("msg"), role, content, createdAt: nowIso() });
  if (session.messages.length > MAX_MESSAGES_PER_SESSION) {
    session.messages.splice(0, session.messages.length - MAX_MESSAGES_PER_SESSION);
  }
}

/**
 * Keeps an opt-out on the chat itself, so a lead made later in the chat never carries consent for
 * that channel. The stored chat is changed too: a chat the officer has taken over is not saved again.
 */
function rememberOptOut(session: ChatSessionRecord, channels: readonly ConsentChannel[]): void {
  session.optOutChannels = [...new Set([...(session.optOutChannels ?? []), ...channels])];
  writeDb((db) => {
    const stored = db.chatSessions.find((item) => item.id === session.id);
    if (stored) stored.optOutChannels = session.optOutChannels;
  });
}

const CHANNEL_WORDS: Record<ConsentChannel, string> = { sms: "text", call: "phone call", email: "email", ai_voice: "automated call" };

function optOutDirective(channels: readonly ConsentChannel[]): string {
  return `\n\nThe visitor just asked not to be contacted by ${channels.map((channel) => CHANNEL_WORDS[channel]).join(", ")}. That is already recorded. Say so in one short sentence, don't argue, don't ask for that contact detail or consent again, and keep helping here in the chat if they want.`;
}

/** Merges tool-reported fields into the session, keeping prior values when the model omits a key. */
function mergeCapturedFields(
  session: ChatSessionRecord,
  input: LeadQualificationToolInput,
): void {
  const next: ChatCapturedFields = { ...session.capturedFields };
  if (input.name !== undefined) next.name = input.name;
  if (input.email !== undefined) next.email = input.email;
  if (input.phone !== undefined) next.phone = input.phone;
  if (input.city !== undefined) next.city = input.city;
  if (input.state !== undefined) next.state = input.state;
  if (input.leadType !== undefined) next.leadType = input.leadType;
  if (input.urgency !== undefined) next.urgency = input.urgency;
  if (input.consent !== undefined) next.consent = input.consent;
  if (input.program !== undefined && LOAN_PROGRAMS.includes(input.program)) next.program = input.program;
  if (input.timeline !== undefined && CHAT_TIMELINES.includes(input.timeline)) next.timeline = input.timeline;
  if (typeof input.priceRange === "string" && input.priceRange.trim()) next.priceRange = input.priceRange.trim().slice(0, 80);
  if (input.occupancy !== undefined && OCCUPANCIES.includes(input.occupancy)) next.occupancy = input.occupancy;
  if (input.propertyType !== undefined && PROPERTY_TYPES.includes(input.propertyType)) next.propertyType = input.propertyType;
  if (input.creditTier !== undefined && CREDIT_TIERS.includes(input.creditTier)) next.creditTier = input.creditTier;
  if (input.purpose !== undefined && LOAN_PURPOSES.includes(input.purpose)) next.purpose = input.purpose;
  if (input.zip !== undefined) {
    const zip = normalizeZip(input.zip);
    if (isValidZip(zip)) next.zip = zip;
  }
  syncLinkedLeadDetails(session.borrowerLeadId, session.capturedFields, next);
  const zipChanged = next.zip !== undefined && next.zip !== session.capturedFields.zip;
  const stateChanged = next.state !== undefined && next.state !== session.capturedFields.state;
  session.capturedFields = next;
  if (zipChanged || stateChanged) rerouteLinkedLead(session);

  if (typeof input.summary === "string" && input.summary.trim()) session.summary = scrubSensitive(input.summary.trim());
  // The readiness score is worked out here from the captured fields, never taken from the model.
  session.leadScore = chatReadinessScore(session);
  if (typeof input.recommendedNextAction === "string" && input.recommendedNextAction.trim()) {
    session.recommendedAction = scrubSensitive(input.recommendedNextAction.trim());
  }

  const f = session.capturedFields;
  if (f.consent === true && f.name && (f.email || f.phone) && f.leadType) {
    session.status = "qualified";
  }
}

/**
 * Loan details given after the lead was already made: copied onto it, so the handoff card, the
 * downloads and the CRM show them. Only what changed in this turn, so nothing older is put back.
 * Name, contact details and consent are left alone: a new number needs its own consent.
 */
function syncLinkedLeadDetails(leadId: string | undefined, before: ChatCapturedFields, after: ChatCapturedFields): void {
  if (!leadId) return;
  const changed: Partial<BorrowerAnswers> = {
    ...(after.timeline !== before.timeline ? { timeline: after.timeline } : {}),
    ...(after.priceRange !== before.priceRange ? { priceRange: after.priceRange } : {}),
    ...(after.occupancy !== before.occupancy ? { occupancy: after.occupancy } : {}),
    ...(after.propertyType !== before.propertyType ? { propertyType: after.propertyType } : {}),
    ...(after.creditTier !== before.creditTier ? { estimatedCreditBand: after.creditTier } : {}),
    ...(after.purpose !== before.purpose ? { loanPurpose: after.purpose } : {}),
  };
  if (Object.keys(changed).length === 0) return;
  writeDb((db) => {
    const lead = db.borrowerLeads.find((item) => item.id === leadId);
    if (lead) lead.answers = { ...lead.answers, ...changed };
  });
}

/**
 * Location given after the lead was already linked:
 * - a house lead moves to the ZIP code's paying loan officer;
 * - a lead given to the page's officer moves to normal routing when that officer turns out not
 *   to be licensed in the borrower's state.
 * Never moves a lead away from a paying officer for any other reason, and never re-sends any alert.
 * A moved lead is sent once to the new officer's CRM link, if they have one.
 */
function rerouteLinkedLead(session: ChatSessionRecord): void {
  const leadId = session.borrowerLeadId;
  const zip = session.capturedFields.zip;
  if (!leadId) return;
  const lead = readDb().borrowerLeads.find((item) => item.id === leadId);
  if (!lead) return;
  let route: ReturnType<typeof routeLead> | null = null;
  let note = "";
  if (lead.assignedLoId === HOUSE_OFFICER_ID && zip) {
    const zipRoute = routeLead({ program: lead.answers.loanProgram, zip });
    if (zipRoute.reason === "zip_owner") {
      route = zipRoute;
      note = `Cerebro: borrower gave ZIP code ${zip}; lead moved to its loan officer.`;
    }
  } else if (session.officerSlug && session.officerUserId && lead.assignedLoId === session.officerUserId) {
    const pageOfficer = officerChatContext(session.officerSlug);
    const location = { zip, state: session.capturedFields.state };
    if (pageOfficer && !officerLicensedFor(pageOfficer, location)) {
      const licensedRoute = routeLead({ program: lead.answers.loanProgram, zip });
      if (licensedRoute.officer.id !== lead.assignedLoId) {
        route = licensedRoute;
        note = "Cerebro: the property is outside this officer's licensed states; lead moved to a licensed loan officer.";
      }
    }
  }
  if (!route) return;
  writeDb((db) => {
    const officerId = route.officer.id;
    const stored = db.borrowerLeads.find((item) => item.id === leadId);
    if (stored) {
      stored.assignedLoId = officerId;
      if (zip) stored.answers = { ...stored.answers, zip };
    }
    const crm = db.crmLeads.find((item) => item.borrowerLeadId === leadId);
    if (crm) {
      crm.assignedLoId = officerId;
      crm.notes.push(note);
    }
    for (const action of db.cerebroActions) {
      if (action.borrowerLeadId === leadId && action.status === "awaiting_approval") action.loId = officerId;
    }
  });
  // The new officer's CRM gets the lead too (their alerts were already covered by the first one).
  queueLeadForOfficer(route.officer.id, leadId);
}

const AUDIENCE_QUESTION = "Happy to help. Are you a loan officer, or are you buying, selling or refinancing a home?";
const OPEN_QUESTION = "Thanks. What can I help you with today?";
const ZIP_QUESTION = "Thanks! What's the ZIP code of the home, or the area you're looking in?";
const NAME_QUESTION = "Got it. What's your name?";
const CONTACT_QUESTION = "Thanks. What's the best email or phone number to reach you?";
const EMAIL_QUESTION = "Thanks. What's the best email to reach you?";
const PHONE_QUESTION = "Thanks. What's the best phone number to reach you?";
const CONSENT_QUESTION = "May a local loan officer contact you by phone, text or email about this? You can say no.";
const ALL_SET_LINE = "Thanks, you're all set. A local loan officer will reach out. Is there anything else I can help with?";
const ASK_AGAIN_LINE = "Sorry, that one didn't come through on my end. Could you ask it again, maybe in different words?";
/** Third blank answer in a row: stop asking and point to a person, so nobody is kept going in circles. */
const STUCK_LINE =
  "I'm having trouble answering in this chat right now, and I don't want to keep you going in circles. Please email support@ypnus.com and a person will help.";
/** The support line as first released. Never sent now, but saved chats can end on it, so it still counts as a backup line. */
const EARLIER_STUCK_LINE =
  "I'm having trouble answering in this chat right now, and I don't want to keep you going in circles. Your messages are saved. Please email support@ypnus.com and a person will pick it up.";
const OFFLINE_REPLY =
  "Cerebro is offline for a moment. Your message has been saved — please try again shortly, or email support@ypnus.com if it's urgent.";
const BUSY_REPLY = "I'm getting a lot of requests right now — please try again in a moment.";
const TROUBLE_REPLY =
  "Sorry, I'm having trouble connecting right now, and your message has been saved. You can book a free consultation at /consultation, or try again in a minute.";
/** The same fixed lines in Spanish. The consent line is the full Spanish question, which is what the record stores. */
const FIXED_LINES_ES: Readonly<Record<string, string>> = {
  [AUDIENCE_QUESTION]: "Con gusto le ayudo. ¿Es usted oficial de préstamos, o quiere comprar, vender o refinanciar una casa?",
  [OPEN_QUESTION]: "Gracias. ¿En qué le puedo ayudar hoy?",
  [ZIP_QUESTION]: "¡Gracias! ¿Cuál es el código postal de la casa o de la zona donde busca?",
  [NAME_QUESTION]: "Entendido. ¿Cómo se llama?",
  [CONTACT_QUESTION]: "Gracias. ¿Cuál es el mejor correo electrónico o teléfono para contactarle?",
  [EMAIL_QUESTION]: "Gracias. ¿Cuál es el mejor correo electrónico para contactarle?",
  [PHONE_QUESTION]: "Gracias. ¿Cuál es el mejor teléfono para contactarle?",
  [CONSENT_QUESTION]: CONTACT_CONSENT_QUESTION_ES,
  [ALL_SET_LINE]: "Gracias, eso es todo. Un oficial de préstamos local le contactará. ¿Le puedo ayudar con algo más?",
  [ASK_AGAIN_LINE]: "Disculpe, no me llegó bien su mensaje. ¿Me lo puede preguntar otra vez, quizás con otras palabras?",
  [STUCK_LINE]: "Tengo problemas para contestar en este chat y no quiero hacerle dar vueltas. Escriba a support@ypnus.com y una persona le ayudará.",
  [OFFLINE_REPLY]: "Cerebro no está disponible en este momento. Su mensaje quedó guardado. Intente de nuevo en un rato o escriba a support@ypnus.com si es urgente.",
  [BUSY_REPLY]: "Estoy recibiendo muchos mensajes en este momento. Intente de nuevo en un momento, por favor.",
  [TROUBLE_REPLY]: "Disculpe, tengo problemas de conexión y su mensaje quedó guardado. Intente de nuevo en un minuto.",
  [OUT_OF_TIME_REPLY]: "Eso tardó más de lo esperado. Envíe su mensaje otra vez, o pregúnteme algo más específico.",
};
const BACKUP_LINES: ReadonlySet<string> = new Set([
  AUDIENCE_QUESTION,
  OPEN_QUESTION,
  ZIP_QUESTION,
  NAME_QUESTION,
  CONTACT_QUESTION,
  EMAIL_QUESTION,
  PHONE_QUESTION,
  CONSENT_QUESTION,
  ALL_SET_LINE,
  ASK_AGAIN_LINE,
  STUCK_LINE,
  EARLIER_STUCK_LINE,
  ...Object.values(FIXED_LINES_ES),
]);

/** One of Cerebro's own fixed lines, in the language of the chat. The model's words never pass through here. */
function inChatLanguage(session: ChatSessionRecord, line: string): string {
  return chatInSpanish(session) ? (FIXED_LINES_ES[line] ?? line) : line;
}

/** The chat's latest Cerebro replies that were, in a row, backup lines rather than the model's own words. */
export function backupLineStreak(session: ChatSessionRecord): string[] {
  const streak: string[] = [];
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const message = session.messages[i];
    if (message.role !== "assistant") continue;
    if (!BACKUP_LINES.has(message.content)) break;
    streak.push(message.content);
  }
  return streak;
}

/** The next missing piece of a borrower's details, or an offer of help. */
function intakeQuestion(session: ChatSessionRecord): string {
  return inChatLanguage(session, nextIntakeQuestion(session));
}

function nextIntakeQuestion(session: ChatSessionRecord): string {
  const f = session.capturedFields;
  if (!f.leadType) {
    // A chat already known to be a loan officer's is never asked who they are again.
    return session.audience === "officer" ? OPEN_QUESTION : AUDIENCE_QUESTION;
  }
  // Nobody who asked not to be contacted is asked for a contact detail or consent again.
  if (f.leadType === "other" || contactRefused(session.optOutChannels)) return OPEN_QUESTION;
  if (!f.zip) return ZIP_QUESTION;
  if (!f.name) return NAME_QUESTION;
  if (!f.email && !f.phone) return { email: EMAIL_QUESTION, phone: PHONE_QUESTION, either: CONTACT_QUESTION }[contactDetailToAsk(session.optOutChannels)];
  if (f.consent !== true) return CONSENT_QUESTION;
  return ALL_SET_LINE;
}

/**
 * Used only when the model returned no text at all. Instead of a dead-end "one moment", asks for
 * the next missing piece of a borrower's details (or offers help), so the chat keeps moving.
 *
 * The question depends only on what the chat has captured. A model that records details but
 * writes nothing still moves the chat on: each turn gets the next question. But when nothing is
 * being captured, it would be the same sentence every turn, whatever the visitor answers (a
 * visitor was stuck on "Are you a loan officer..." this way). So a line already sent in the
 * current run of backup lines is not sent again: Cerebro asks the visitor to rephrase instead,
 * and after that says it is having trouble and gives the support address.
 */
export function fallbackReply(session: ChatSessionRecord): string {
  const sent = new Set(backupLineStreak(session));
  const was = (line: string) => sent.has(line) || sent.has(FIXED_LINES_ES[line]);
  const next = CUSTOMER_FACING_MODES.includes(session.mode) ? intakeQuestion(session) : ASK_AGAIN_LINE;
  if (!sent.has(next)) return next;
  return inChatLanguage(session, was(ASK_AGAIN_LINE) || was(STUCK_LINE) || sent.has(EARLIER_STUCK_LINE) ? STUCK_LINE : ASK_AGAIN_LINE);
}

function inferLoanProgram(leadType: ChatCapturedFields["leadType"]): LoanProgram {
  return leadType === "refinance" ? "REFI" : "CONVENTIONAL";
}

const LOAN_PROGRAMS: readonly LoanProgram[] = ["FHA", "VA", "CONVENTIONAL", "DSCR", "HELOC", "REFI", "JUMBO"];
const CHAT_TIMELINES: readonly NonNullable<ChatCapturedFields["timeline"]>[] = ["lt_30", "1_3_months", "3_6_months", "6_plus_months", "unsure"];

const OCCUPANCIES: readonly PropertyOccupancy[] = ["primary_residence", "second_home", "investment"];
const PROPERTY_TYPES: readonly NonNullable<ChatCapturedFields["propertyType"]>[] = ["single_family", "condo", "townhouse", "multi_family", "manufactured"];
const CREDIT_TIERS: readonly NonNullable<ChatCapturedFields["creditTier"]>[] = ["740-850", "670-739", "620-669", "580-619", "unknown"];
const LOAN_PURPOSES: readonly LoanPurpose[] = ["purchase", "refinance", "cash_out_refinance", "heloc"];

/** What the chat captured, in the shape the intake form and the scorer use. Nothing is invented. */
function chatAnswers(f: ChatCapturedFields): BorrowerAnswers {
  return {
    // The program the borrower named wins; otherwise the old inference from the lead type.
    loanProgram: f.program ?? inferLoanProgram(f.leadType),
    name: f.name,
    email: f.email,
    phone: f.phone,
    zip: f.zip,
    contactConsent: f.consent,
    purchaseRefiIntent: f.leadType === "refinance" ? "refinance" : f.leadType === "buyer" ? "purchase" : "unsure",
    ...(f.timeline ? { timeline: f.timeline } : {}),
    ...(f.occupancy ? { occupancy: f.occupancy } : {}),
    ...(f.propertyType ? { propertyType: f.propertyType } : {}),
    ...(f.creditTier ? { estimatedCreditBand: f.creditTier } : {}),
    ...(f.priceRange ? { priceRange: f.priceRange } : {}),
    ...(f.purpose ? { loanPurpose: f.purpose } : {}),
  };
}

/**
 * The 0-100 readiness score for a borrower chat: the same fixed points every other lead gets
 * (src/lib/scoring/lead-score.ts), from the fields captured so far and the chat itself. The same
 * fields always give the same number; the model has no say in it.
 */
export function chatReadinessScore(session: Pick<ChatSessionRecord, "createdAt" | "capturedFields" | "messages">, now: Date = new Date()): number {
  return scoreLead({ lead: { createdAt: session.createdAt, answers: chatAnswers(session.capturedFields) }, chat: session, now }).score;
}

function inferLeadQuality(score: number | undefined): LeadQuality {
  if (score === undefined) return "developing";
  if (score >= 80) return "prime";
  if (score >= 60) return "strong";
  if (score >= 35) return "developing";
  return "watch";
}

/**
 * A borrower who said yes to being contacted and then, later in the same chat, says no. The lead
 * and its consent record already exist by then, so the change of mind has to be written to the
 * consent record too: that record, not the chat, is what every send checks. Also drops anything
 * already queued for them. Does nothing unless the chat's latest answer is a clear no, and
 * records it once.
 */
function recordChatConsentWithdrawal(session: ChatSessionRecord): void {
  const leadId = session.borrowerLeadId;
  if (!leadId || session.capturedFields.consent !== false) return;
  const latest = latestConsent(readDb(), leadId, "email");
  if (!latest || latest.granted) recordOptOutAllChannels(leadId, `chat_assistant:${session.id}`);
  cancelPendingFollowUps(leadId);
}

/**
 * Hands a qualified lead_qualification session off into the same deterministic
 * borrower-lead / CRM store the manual intake flow uses, so an MLO sees it
 * alongside every other lead. Chat-captured fields don't map to the full
 * intake questionnaire, so this builds a minimal snapshot from only what the
 * chat actually captured (name/email/phone/leadType/urgency/summary/score)
 * rather than fabricating financial specifics the model never asked about.
 * No-ops if the session isn't qualified yet, or already has a linked lead —
 * never creates a second borrower/CRM lead for the same session.
 */
export function linkQualifiedLead(session: ChatSessionRecord, from: { ipAddress?: string } = {}): void {
  recordChatConsentWithdrawal(session);
  // The yes can come a turn or more before there is enough for a lead: keep the time and address of the yes itself.
  if (session.capturedFields.consent !== true) delete session.consentGiven;
  else if (!session.borrowerLeadId) session.consentGiven ??= { at: nowIso(), ...(from.ipAddress ? { ipAddress: from.ipAddress } : {}) };
  if (session.status !== "qualified") return;
  if (session.borrowerLeadId || session.crmLeadId) return;

  const f = session.capturedFields;
  const answers: BorrowerAnswers = chatAnswers(f);
  // A channel they asked us not to use earlier in this chat is left out of the consent.
  // The Spanish question asks about email and calls only, so a yes to it never allows a text.
  const spanish = chatInSpanish(session);
  const asked: readonly ConsentChannel[] = spanish ? CONSENT_CHANNELS_ES : ["email", "sms", "call"];
  const channels = asked.filter((channel) => !session.optOutChannels?.includes(channel));
  if (spanish) answers.preferredLanguage = "es";
  if (channels.length === 0) answers.contactConsent = false;
  // Scored here as well, so a session linked without a capture call still carries the fixed-points score.
  session.leadScore = chatReadinessScore(session);

  const qualification: QualificationSummary = {
    programScores: { overallScore: session.leadScore },
    leadQuality: inferLeadQuality(session.leadScore),
    urgency: f.urgency ?? "standard",
    recommendedNextStep:
      session.recommendedAction ?? "Follow up with the lead captured via the AI assistant.",
    rationale: [
      session.summary ?? "Captured via the ypnus.com lead-qualification assistant.",
      ...(f.priceRange ? [`Price range the borrower gave: ${f.priceRange}`] : []),
    ],
  };

  // Routes to the paying loan officer who holds the borrower's ZIP code, or the house book.
  // A chat on an officer's own page goes to that officer, unless the property is in a state
  // they aren't licensed in (then the usual ZIP code routing picks a licensed officer).
  const pageOfficer = session.officerSlug ? officerChatContext(session.officerSlug) : null;
  const officerSlug =
    pageOfficer && officerLicensedFor(pageOfficer, { zip: f.zip, state: f.state }) ? pageOfficer.slug : undefined;
  const route = routeLead({ program: answers.loanProgram, zip: answers.zip, officerSlug });
  // The assistant asks the fixed consent question word for word (see prompts.ts and
  // src/lib/sms-program.ts). The entry stores that wording and names the chat session, whose
  // transcript is the record of exactly what was asked and answered.
  const result = logCrmActivity(answers, qualification, route.officer.id, session.funnelSource, session.id, {
    source: `chat_assistant:${session.id}`,
    textShown: spanish ? CONTACT_CONSENT_QUESTION_ES : CONTACT_CONSENT_QUESTION,
    channels: [...channels],
    refused: session.optOutChannels,
    ...session.consentGiven,
  });
  delete session.consentGiven;

  session.borrowerLeadId = result.borrowerLeadId;
  session.crmLeadId = result.crmLeadId;

  notifyAssignedOfficer({
    loId: route.officer.id,
    borrowerLeadId: result.borrowerLeadId,
    loanProgram: answers.loanProgram,
    answers,
    qualification,
  });
  void emailNewLeadAlert({
    officer: route.officer,
    routeReason: route.reason,
    borrowerLeadId: result.borrowerLeadId,
    loanProgram: answers.loanProgram,
    answers,
    qualification,
  });

  // Scheduled follow-up emails, as form leads get (off unless the server turns it on). Queued
  // only with the borrower's consent and an email address; each one is checked again for
  // consent, opt-out, a booked call, licensing and advertising rules when it comes due
  // (src/lib/automation.ts, src/lib/outreach.ts). A failure here never loses the lead.
  // The emails are about a home loan, so only someone buying or refinancing gets them. A ZIP
  // code is required because it is how each email is checked against the states the officer is
  // licensed in; a lead that named a state but no ZIP code gets none.
  if (chatLeadJourneyEnabled() && (f.leadType === "buyer" || f.leadType === "refinance") && /^\d{5}$/.test(f.zip?.trim() ?? "")) {
    try {
      scheduleBorrowerJourney(result.borrowerLeadId, answers, { plans: CHAT_LEAD_JOURNEY_PLANS });
    } catch (error) {
      console.error("[chat-agent] could not schedule the chat lead's follow-ups", error);
    }
  }
}

/**
 * Only an explicit command runs the autopilot without the model ("run website autopilot",
 * "start the autopilot"). Looser phrases such as "get me more leads" used to match too,
 * skipping the model and creating a batch of generic change records every time; those now
 * go to the model, which can call run_website_autopilot itself when it fits.
 */
const AUTOPILOT_COMMAND = /^\s*(please\s+)?(run|start)\s+(the\s+|my\s+)?(website\s+)?autopilot\b/i;

export function matchesAutopilotCommand(message: string): boolean {
  return AUTOPILOT_COMMAND.test(message);
}

/**
 * Runs the Website/Profile Autopilot for an mlo_dashboard session that explicitly asked for
 * it. Deterministic and provider-independent, so it works even without an AI provider. It
 * only drafts changes (deduplicated in runWebsiteAutopilot); nothing is published here.
 */
function runAutopilotTurn(session: ChatSessionRecord, input: AssistantTurnInput): AssistantTurnResult {
  // Free plan: the same check as a preview, saved and applied nowhere (src/lib/free-tier.ts).
  const preview = input.paidPlan !== true;
  const plan: WebsiteAutopilotPlan = preview
    ? generateWebsiteAutopilotPlan({ userId: input.userId, pageType: "profile", leadGoal: "all" })
    : runWebsiteAutopilot({
        userId: input.userId,
        pageType: "profile",
        leadGoal: "all",
        autonomy: input.userId ? readAgentOnboarding(input.userId)?.autonomy : undefined,
      });

  const reply = preview ? autopilotPreviewReply(plan) : plan.summaryForMlo;
  appendMessage(session, "assistant", reply);
  session.updatedAt = nowIso();
  saveChatSession(session);

  return {
    sessionId: session.id,
    reply,
    capturedFields: session.capturedFields,
    summary: session.summary,
    leadScore: session.leadScore,
    recommendedAction: session.recommendedAction,
    status: session.status,
    borrowerLeadId: session.borrowerLeadId,
    crmLeadId: session.crmLeadId,
    providerConfigured: getAiProvider() !== null,
    autopilot: {
      summaryForMlo: preview ? reply : plan.summaryForMlo,
      autoAppliedCount: preview ? 0 : plan.autoAppliedCount,
      needsApprovalCount: preview ? 0 : plan.needsApprovalCount,
      dryRun: true,
      topChanges: plan.changes
        .slice(0, 5)
        .map((c) => ({ title: c.title, status: c.status, riskLevel: c.riskLevel, expectedBenefit: c.expectedBenefit })),
    },
  };
}

/** What a Free-plan autopilot run shows: the changes Cerebro would make, none applied. */
export function autopilotPreviewReply(plan: WebsiteAutopilotPlan): string {
  const lines = plan.changes.slice(0, 5).map((change) => `- ${change.title}`);
  if (lines.length === 0) {
    return `Autopilot preview: your page looks good right now. On a paid plan Cerebro keeps checking it and applies improvements for you: ${marketingUrl("/pricing")}`;
  }
  return [
    `Autopilot preview: here's what I'd change on your page.`,
    ...lines,
    "",
    `Nothing was changed: on the Free plan this is a preview. A paid plan has me apply these and keep your page improving on autopilot: ${marketingUrl("/pricing")}`,
  ].join("\n");
}

/**
 * Never surfaces a provider's raw error text (billing balances, key problems, request ids) to a
 * visitor. The detail is already in the server log via console.error at the call site.
 */
function describeProviderError(error: unknown, mode: AssistantMode): string {
  if (mode === "mlo_dashboard") {
    if (error instanceof Anthropic.RateLimitError) {
      return "I'm handling a lot of requests right now. Give me a minute and send that again.";
    }
    return "I couldn't finish that just now. Your message is saved — please try again in a minute. If it keeps happening, email support@ypnus.com and we'll sort it out.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return BUSY_REPLY;
  }
  return TROUBLE_REPLY;
}

/** Daily cap on model-answered dashboard messages per signed-in user (cost guard). */
export const PAID_DAILY_MESSAGE_LIMIT = 200;
/** Free plan: a taste of Cerebro, not the whole thing (src/lib/free-tier.ts). Was 30 before Nov 2026. */
export const FREE_DAILY_MESSAGE_LIMIT = 15;

export function dailyMessageLimit(paidPlan: boolean): number {
  return paidPlan ? PAID_DAILY_MESSAGE_LIMIT : FREE_DAILY_MESSAGE_LIMIT;
}

function utcDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Model-answered mlo_dashboard messages this user has sent today, across all their sessions. */
export function countUserMessagesToday(userId: string, now: Date = new Date()): number {
  const today = utcDay(now);
  return readDb()
    .chatSessions.filter(
      (session) => session.mode === "mlo_dashboard" && session.userId === userId && session.usageDay === today,
    )
    .reduce((total, session) => total + (session.usageCount ?? 0), 0);
}

/**
 * Model-answered messages today in this device's loan-officer chats on the public site
 * (homebuyer chats and chats with no signal yet are not counted).
 */
export function countVisitorOfficerMessagesToday(visitorKey: string, now: Date = new Date()): number {
  const today = utcDay(now);
  return readDb()
    .chatSessions.filter(
      (session) =>
        session.mode === "public_site" &&
        session.visitorKey === visitorKey &&
        session.audience === "officer" &&
        session.usageDay === today,
    )
    .reduce((total, session) => total + (session.usageCount ?? 0), 0);
}

function recordModelUsage(session: ChatSessionRecord): void {
  const today = utcDay();
  if (session.usageDay !== today) {
    session.usageDay = today;
    session.usageCount = 0;
  }
  session.usageCount = (session.usageCount ?? 0) + 1;
}

/** How many recent messages are sent to the model each turn (the full transcript stays saved). */
export const MODEL_HISTORY_LIMIT = 20;

/**
 * The last MODEL_HISTORY_LIMIT messages, starting on a user message (the Messages API
 * expects the conversation to open with the user).
 */
export function trimHistoryForModel(messages: ChatMessageRecord[]): AiMessage[] {
  const recent = messages.slice(-MODEL_HISTORY_LIMIT);
  const firstUser = recent.findIndex((message) => message.role === "user");
  return (firstUser === -1 ? [] : recent.slice(firstUser)).map((message) => ({
    role: message.role,
    // Chats saved before messages were cleaned on the way in can still hold one of these numbers.
    content: scrubSensitive(message.content),
  }));
}

/** By text, answers are short. History sent to the model opens on the borrower's message, so a first text we sent is told to it here. */
function textMessageDirective(session: ChatSessionRecord): string {
  if (session.funnelSource !== TEXT_CHAT_SOURCE) return "";
  const [opening] = session.messages;
  const began = opening?.role === "assistant" ? ` It began with your own text: "${opening.content}" If they reply CALL or say yes, look up real open times with schedule_meeting and offer two or three.` : "";
  return `\n\nThis conversation is by text message. Keep every answer to one or two short sentences.${began}`;
}

/** Tells Cerebro which listing form the officer has open, built from their own saved answers. */
function listingStepFor(input: AssistantTurnInput): string {
  if (input.mode !== "mlo_dashboard" || !input.userId || !input.listingStep) return "";
  const record = readLocalListings(input.userId);
  const facts = packFactsForUser(input.userId, record);
  if (!facts) return "";
  return listingStepNote(input.listingStep.site, input.listingStep.label, buildListingPacks(facts, record?.done ?? []));
}

/**
 * Runs one turn of the assistant conversation: persists the user message,
 * calls the configured AI provider (if any), extracts structured lead
 * fields for lead_qualification mode, and persists the assistant's reply.
 *
 * Always persists the session — the file-backed store (src/lib/db.ts) is
 * always present in this app and degrades to in-memory-only on read-only
 * filesystems on its own, so there is no "if the database exists" branch
 * to take here.
 */
export async function runAssistantTurn(input: AssistantTurnInput): Promise<AssistantTurnResult> {
  const session = loadOrCreateSession(input);
  if (input.language && session.mode !== "mlo_dashboard") session.language = input.language;
  // Before anything is saved, forwarded to the officer or sent to the model. Cleaned first and cut
  // to length second, so a number sitting on the cut is still recognised.
  const cleaned = removeSensitiveData(input.userMessage.trim());
  const userMessage = cleaned.text.slice(0, MAX_MESSAGE_LENGTH);
  // "Don't text me", "not interested": recorded by fixed rules, whatever the model makes of it.
  // The public site's chat serves homebuyers too, so a "no" there is kept before a lead exists.
  const optOut = session.mode === "mlo_dashboard" && !session.borrowerLeadId ? null : applyOptOutFromChat({ leadId: session.borrowerLeadId, sessionId: session.id, text: userMessage });
  if (optOut) rememberOptOut(session, optOut.channels);
  if (session.mode === "lead_qualification" && session.handledBy === "officer") {
    // Live Takeover: the loan officer answers this chat, so Cerebro stays silent.
    const stored = appendBorrowerMessageIfTakenOver(session.id, userMessage);
    if (stored) return humanModeResult(stored);
  }
  appendMessage(session, "user", userMessage);
  if (session.officerUserId && session.messages.filter((message) => message.role === "user").length === 1) {
    alertOfficerOfNewChat(session.officerUserId, session.id);
  }

  if (input.mode === "mlo_dashboard" && matchesAutopilotCommand(userMessage)) {
    return runAutopilotTurn(session, input);
  }

  if (input.mode === "mlo_dashboard" && input.userId) {
    const limit = dailyMessageLimit(input.paidPlan === true);
    if (countUserMessagesToday(input.userId) >= limit) {
      const reply = input.paidPlan
        ? `You've reached today's limit of ${limit} Cerebro messages. It resets at midnight UTC — or email support@ypnus.com if you need more today.`
        : `You've used today's ${limit} free Cerebro messages. They reset at midnight UTC. A paid plan raises that to ${PAID_DAILY_MESSAGE_LIMIT} a day and is the only way to lock your ZIP code: ${marketingUrl("/pricing")}`;
      appendMessage(session, "assistant", reply);
      session.updatedAt = nowIso();
      saveChatSession(session);
      return {
        sessionId: session.id,
        reply,
        capturedFields: session.capturedFields,
        status: session.status,
        providerConfigured: getAiProvider() !== null,
        limitReached: true,
      };
    }
  }

  if (
    input.mode === "public_site" &&
    session.visitorKey &&
    // Only a chat already known to be a loan officer's: a new or unclassified chat may be a homebuyer.
    session.audience === "officer" &&
    countVisitorOfficerMessagesToday(session.visitorKey) >= FREE_VISITOR_DAILY_MESSAGES
  ) {
    // Only reached once this device's loan-officer chats used today's free replies; homebuyers never are.
    const reply = `That's today's free Cerebro chat on the site. Create a free account to keep going (it adds more messages and one real Cerebro action a day): ${marketingUrl(FREE_SIGNUP_HREF)} Or see what a paid plan does on autopilot: ${marketingUrl("/pricing")}`;
    appendMessage(session, "assistant", reply);
    session.updatedAt = nowIso();
    saveChatSession(session);
    return {
      sessionId: session.id,
      reply,
      capturedFields: session.capturedFields,
      status: session.status,
      providerConfigured: getAiProvider() !== null,
      limitReached: true,
    };
  }

  const provider = input.modelPaused ? null : getAiProvider();
  if (!provider) {
    // Once an AI provider key is set in the deployment environment this branch stops
    // firing automatically. The visitor-facing text never names keys or setup steps.
    // The kill switch takes this same path on purpose, so a borrower's message is never lost.
    console.warn(
      input.modelPaused
        ? "[chat-agent] Cerebro kill switch is on; returning the offline reply."
        : "[chat-agent] no AI provider configured; returning the offline reply.",
    );
    const reply = inChatLanguage(session, OFFLINE_REPLY);
    appendMessage(session, "assistant", reply);
    session.updatedAt = nowIso();
    saveChatSession(session);
    return {
      sessionId: session.id,
      reply,
      capturedFields: session.capturedFields,
      summary: session.summary,
      leadScore: session.leadScore,
      recommendedAction: session.recommendedAction,
      status: session.status,
      borrowerLeadId: session.borrowerLeadId,
      crmLeadId: session.crmLeadId,
      providerConfigured: false,
      replyMessageId: session.messages.at(-1)?.id,
    };
  }

  const preparation = CUSTOMER_FACING_MODES.includes(session.mode) ? mortgagePreparationAnswer(userMessage) : undefined;
  const system =
    (preparation
      ? systemPromptFor(session) + "\nAnswer the visitor's preparation question first. Use this guidance: " + preparation
      : systemPromptFor(session)) +
    turnDirective(session, userMessage) +
    textMessageDirective(session) +
    (cleaned.removed.length > 0 ? SENSITIVE_REMOVED_DIRECTIVE : "") +
    (optOut && (session.mode !== "public_site" || session.audience !== "officer") ? optOutDirective(optOut.channels) : "") +
    listingStepFor(input);
  const history = trimHistoryForModel(session.messages);
  if (input.mode === "mlo_dashboard" || input.mode === "public_site") recordModelUsage(session);

  let reply: string;
  let handoffPhone: string | undefined;
  try {
    const { text, actionCalls } = await runWithTools(
      provider,
      system,
      history,
      toolsForMode(input.mode),
      session,
      (call) => {
        mergeCapturedFields(session, call.input as LeadQualificationToolInput);
        // Link as soon as qualification completes (not just at the end of the
        // turn) so a schedule_meeting call later in the same turn sees a
        // linked session immediately — see runWithTools's doc comment.
        try {
          linkQualifiedLead(session, { ipAddress: input.ipAddress });
        } catch (error) {
          console.error("[chat-agent] linkQualifiedLead (mid-turn) failed", error);
        }
      },
      { userId: input.userId, userEmail: input.userEmail, paidPlan: input.paidPlan === true },
      // The starter kit is written inside one tool call, so public chats get a larger output cap.
      // A signed-in loan officer's Cerebro runs multi-step jobs, so it thinks them through first.
      input.mode === "public_site" ? { maxTokens: 4096 } : input.mode === "mlo_dashboard" ? { thinking: "deep" } : {},
    );

    if (!text.trim()) {
      // Diagnostics only (no message text): a blank answer is replaced by a backup line below.
      console.warn(
        `[chat-agent] blank model reply provider=${provider.name} mode=${session.mode} backupStreak=${backupLineStreak(session).length} ` +
          `history=${history.length} tools=${actionCalls.map((call) => call.toolName).join(",") || "none"}`,
      );
    }
    // The preparation answer is English, so a Spanish chat gets the next question instead.
    reply = preparation && !chatInSpanish(session) && (!text.trim() || text === OUT_OF_TIME_REPLY) ? preparation : text.trim() || fallbackReply(session);
    if (reply === OUT_OF_TIME_REPLY) reply = inChatLanguage(session, reply);
    // The gate on what is said, whatever the model wrote (src/lib/ai/reply-guard.ts).
    const guarded = guardAssistantReply(reply, session.mode, chatInSpanish(session));
    if (guarded.blocked.length > 0) {
      console.warn(`[chat-agent] reply blocked mode=${session.mode} rules=${guarded.blocked.join(",")}`);
      reply = guarded.reply;
      await recordChatAudit({
        id: newChatAuditId(),
        timestamp: nowIso(),
        kind: "reply_blocked",
        sessionId: session.id,
        mode: session.mode,
        ...(session.mode === "mlo_dashboard" && input.userId ? { userId: input.userId } : {}),
        rules: guarded.blocked,
      });
    }
    if (actionCalls.some((call) => call.toolName === "request_human_handoff")) {
      handoffPhone = resolveHandoffPhone();
    }
    if (CUSTOMER_FACING_MODES.includes(session.mode)) {
      // src/lib/ai/next-step.ts: someone in hardship never gets the intake line or legal and tax
      // detail, and a borrower's reply never stops at a dead end.
      if (sessionHardship(session).length > 0 && (guarded.blocked.length > 0 || hardshipOverreach(reply))) {
        if (guarded.blocked.length === 0) console.warn(`[chat-agent] hardship reply replaced mode=${session.mode}`);
        // The full message goes out once; after that a short line and the next intake question.
        const missing = missingBorrowerField(session.capturedFields, session.optOutChannels);
        reply = hardshipReplacement(session, missing === "zip" || missing === "name" || missing === "contact" ? intakeQuestion(session) : undefined);
      }
      reply = ensureNextStep(reply, {
        session,
        nextQuestion: intakeQuestion(session),
        neverAppend: [ALL_SET_LINE, CONSENT_QUESTION, OPEN_QUESTION].flatMap((line) => [line, FIXED_LINES_ES[line]]),
        handedOff: handoffPhone !== undefined,
      });
    }
  } catch (error) {
    console.error("[chat-agent] provider.generate failed", error);
    reply = inChatLanguage(session, describeProviderError(error, input.mode));
  }

  try {
    linkQualifiedLead(session, { ipAddress: input.ipAddress });
  } catch (error) {
    console.error("[chat-agent] linkQualifiedLead failed", error);
  }

  // The officer may have taken over while the model was answering: keep their takeover and
  // messages, and drop Cerebro's reply so the borrower only hears from the officer.
  if (session.mode === "lead_qualification" && reconcileWithStored(session)) {
    session.updatedAt = nowIso();
    saveChatSession(session);
    return humanModeResult(session);
  }

  appendMessage(session, "assistant", reply);
  session.updatedAt = nowIso();
  saveChatSession(session);

  return {
    sessionId: session.id,
    reply,
    capturedFields: session.capturedFields,
    summary: session.summary,
    leadScore: session.leadScore,
    recommendedAction: session.recommendedAction,
    status: session.status,
    borrowerLeadId: session.borrowerLeadId,
    crmLeadId: session.crmLeadId,
    providerConfigured: true,
    replyMessageId: session.messages.at(-1)?.id,
    ...(handoffPhone ? { handoffRequested: true, handoffPhone } : {}),
  };
}
