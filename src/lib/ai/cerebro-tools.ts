import { executeUpdateMyBorrower, UPDATE_MY_BORROWER_TOOL } from "./borrower-update-tool";
import {
  consumeFreeAction,
  releaseFreeAction,
  listWebsiteAutopilotChanges,
  readAgentOnboarding,
  readDb,
  saveAutopilotRun,
  writeDb,
  saveWebsiteAutopilotChange,
} from "@/lib/db";
import { checkMarketingCompliance } from "@/lib/ai/marketing-compliance";
import { runAgent } from "@/lib/agents/coreAgent";
import { decideQueuedAction, MAX_EDITED_BODY, queueViewFor } from "@/lib/cerebro-queue";
import { GENERIC_MARKETING_DISCLOSURES, withMarketingDisclosures } from "@/lib/compliance/guardrails";
import type { PlatformChannel } from "@/lib/agents/marketingAgent";
import type { AutopilotPageType } from "@/lib/types";
import { canManageAppointment, cancelAppointment, listUpcoming } from "@/lib/appointments";
import { CUSTOMER_PORTAL_URL, marketingUrl } from "@/lib/site";
import { isLiveSubscription } from "@/lib/subscription-live";
import { getWordPressAutopilotStatus } from "@/lib/wordpress";
import { FREE_DAILY_ACTIONS, FREE_METERED_TOOLS, PAID_ONLY_TOOLS, upgradeRequiredResult, utcDay } from "@/lib/free-tier";
import {
  complianceOfficerOf,
  executeDraftPrequalLetter,
  executeDraftRateAlerts,
  executeRunFollowUps,
  OFFICER_FOLLOW_UP_TOOL_NAMES,
  OFFICER_FOLLOW_UP_TOOLS,
} from "./follow-up-tools";
import { executeLocalSeoTool, LOCAL_SEO_TOOL_NAMES, LOCAL_SEO_TOOLS } from "./local-seo-tools";
import { getAiProvider, type AiToolCall, type AiToolDefinition } from "./provider";
import { executeSocialTool, SOCIAL_TOOL_NAMES, SOCIAL_TOOLS } from "./social-tools";
import { rateLimit } from "@/lib/rate-limit";
import { reviewSite } from "@/lib/website-seo/autopilot-review";
import { cleanPlace, contextForUser, readLastWebsiteCheck, saveAutopilotReview, saveWebsiteCheck, storedReport } from "@/lib/website-seo/officer";
import { fetchPageSpeed, runWebsiteCheck, WebsiteCheckError } from "@/lib/website-seo/run";
import {
  buildAutopilotRunRecord,
  generateWebsiteAutopilotPlan,
  runWebsiteAutopilot,
  type AutopilotAutonomy,
  type LeadGoal,
} from "./website-autopilot";

/**
 * Cerebro's toolset for a signed-in loan officer (mlo_dashboard mode). Every
 * executor is scoped to the caller's own userId/email - a tool never takes a
 * userId or leadId from the model, so a prompt-injected message cannot reach
 * another officer's data. Content tools only DRAFT; nothing here sends email or
 * SMS, or publishes to a live site.
 */

export interface MloToolContext {
  userId?: string;
  userEmail?: string;
  /** True for an active paid plan or an admin. Free accounts get previews and FREE_DAILY_ACTIONS a day (src/lib/free-tier.ts). */
  paidPlan?: boolean;
}

export const MLO_TOOL_NAMES = new Set([
  "get_my_pipeline",
  "run_website_autopilot",
  "list_pending_website_changes",
  "decide_website_change",
  "draft_marketing_content",
  "draft_landing_page",
  "list_queued_actions",
  "decide_queued_action",
  "set_reply_mode",
  "get_my_account",
  "list_appointments",
  "cancel_appointment",
  "catch_up",
  "todays_leads",
  "work_my_leads",
  "my_results",
  "my_moves",
  "update_my_borrower",
  ...OFFICER_FOLLOW_UP_TOOL_NAMES,
  ...LOCAL_SEO_TOOL_NAMES,
  ...SOCIAL_TOOL_NAMES,
]);

export const GET_MY_PIPELINE_TOOL: AiToolDefinition = {
  name: "get_my_pipeline",
  description:
    "List the signed-in loan officer's own most recent leads (quality band, urgency, status, recommended next step). Use before advising on who to contact first.",
  inputSchema: {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 15, description: "How many recent leads to return. Default 8." },
    },
    additionalProperties: false,
  },
};

export const RUN_WEBSITE_AUTOPILOT_TOOL: AiToolDefinition = {
  name: "run_website_autopilot",
  description:
    "Review and improve the loan officer's own website: reads the real page (pass url, or it uses their last checked site), says what already works, and returns Cerebro's rewrites for only the parts that hold it back (page title, Google description, main headline, opening paragraph, main button), most important first, each with the current wording and why. Tell them what to keep, then the top changes with before and after, and point them to Website Autopilot in the dashboard for the side-by-side preview and to save the ones they want. Nothing is published. Without url or a checked site, ask for their website address. pageType profile with no url improves their YPN USA profile page instead.",
  inputSchema: {
    type: "object",
    properties: {
      url: { type: "string", description: "Their website address, when they gave one." },
      pageType: { type: "string", enum: ["profile", "landing_page", "seo", "chatbot", "lead_form"] },
      leadGoal: { type: "string", enum: ["buyer", "seller", "refinance", "all"] },
      marketCity: { type: "string" },
      marketState: { type: "string", description: "Two-letter state code." },
      currentCopy: { type: "string", description: "The officer's current headline/intro text, if they gave it." },
      currentChatbotIntro: { type: "string" },
      existingSeoTitle: { type: "string" },
      existingMetaDescription: { type: "string" },
    },
    additionalProperties: false,
  },
};

export const LIST_PENDING_WEBSITE_CHANGES_TOOL: AiToolDefinition = {
  name: "list_pending_website_changes",
  description:
    "List website/profile changes held for the officer's approval (id, title, before/after text, risk, reason). Call this when the officer asks what is waiting on them.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const DECIDE_WEBSITE_CHANGE_TOOL: AiToolDefinition = {
  name: "decide_website_change",
  description:
    "Approve or reject one held website/profile change by id. Only call this after the officer has explicitly said to approve or reject that specific change - never on your own initiative. Read the after-text back to them first if they have not seen it.",
  inputSchema: {
    type: "object",
    properties: {
      changeId: { type: "string" },
      decision: { type: "string", enum: ["approve", "reject"] },
    },
    required: ["changeId", "decision"],
    additionalProperties: false,
  },
};

export const DRAFT_MARKETING_CONTENT_TOOL: AiToolDefinition = {
  name: "draft_marketing_content",
  description:
    "Draft (never send) marketing copy for the officer to review: a social post, email, ad copy, a Google Business Profile post, a Google Business Profile description, or a co-branded piece with a real estate agent (realtor_co_marketing: give partnerName, and city if known). Returns text only. The server checks the draft against mortgage advertising rules: keep rates, percentages, payment amounts, guarantees, urgency and track-record numbers out of the goal, topic and audience, or it returns needs_changes with what to remove and no draft.",
  inputSchema: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["social_post", "email", "ad_copy", "gmb_post", "gmb_description", "realtor_co_marketing"] },
      partnerName: { type: "string", maxLength: 120, description: "For realtor_co_marketing: the real estate agent's name." },
      partnerBrokerage: { type: "string", maxLength: 120, description: "For realtor_co_marketing: the agent's brokerage, if known." },
      goal: { type: "string", description: "What the content should accomplish, in the officer's words." },
      audience: { type: "string", description: "Who it is for, e.g. first-time buyers in Fresno." },
      channel: { type: "string", enum: ["facebook", "instagram", "linkedin", "email", "sms", "ad"], description: "For social_post/email/ad_copy." },
      topic: { type: "string" },
      brandVoice: { type: "string", description: "Tone, e.g. warm and plain-spoken." },
      businessName: { type: "string", description: "For gmb_post/gmb_description." },
      city: { type: "string", description: "For gmb_post/gmb_description." },
      services: { type: "array", items: { type: "string" }, description: "For gmb_post/gmb_description." },
      keywords: { type: "array", items: { type: "string" }, description: "For gmb_post/gmb_description." },
      gmbGoal: { type: "string", enum: ["update", "promotion", "announcement"] },
    },
    required: ["kind", "goal"],
    additionalProperties: false,
  },
};

export const DRAFT_LANDING_PAGE_TOOL: AiToolDefinition = {
  name: "draft_landing_page",
  description:
    "Draft copy for a landing page or a website page with a specified audience and sections. Returns a draft for review.",
  inputSchema: {
    type: "object",
    properties: {
      goal: { type: "string", description: "e.g. get first-time buyers to book a consultation" },
      offer: { type: "string", description: "e.g. free home-buying game plan session" },
      audience: { type: "string", description: "Who the requested page serves." },
      sections: { type: "array", items: { type: "string" }, maxItems: 10, description: "Requested sections in reading order." },
    },
    required: ["goal", "offer"],
    additionalProperties: false,
  },
};

export const LIST_QUEUED_ACTIONS_TOOL: AiToolDefinition = {
  name: "list_queued_actions",
  description:
    "List what Cerebro queued for this loan officer: items waiting for them (callback requests, prequal requests and letters, and any email Cerebro couldn't send on its own, with needsYou saying why) plus the emails Cerebro already sent to borrowers for them. Also returns their reply mode. Call when they ask what needs them, who wants a call, or what Cerebro did.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const DECIDE_QUEUED_ACTION_TOOL: AiToolDefinition = {
  name: "decide_queued_action",
  description:
    "Mark one queued item approved or dismissed by id, optionally with the officer's edited text. Approving an email check-in, first reply or rate alert lets Cerebro email it to the borrower within 5 minutes, once the borrower's consent and the compliance checks allow; texts, calls, callbacks and prequal letters are never sent by Cerebro, so give the officer the final text. Only call after the officer explicitly says to approve or dismiss that specific item.",
  inputSchema: {
    type: "object",
    properties: {
      actionId: { type: "string" },
      decision: { type: "string", enum: ["approve", "dismiss"] },
      editedBody: { type: "string", description: "The officer's own edited wording, if they changed it." },
      version: { type: "string", description: "The item's version from list_queued_actions, so a draft rewritten since the officer saw it is never decided." },
    },
    required: ["actionId", "decision"],
    additionalProperties: false,
  },
};

export const SET_REPLY_MODE_TOOL: AiToolDefinition = {
  name: "set_reply_mode",
  description:
    "Set how Cerebro follows up with this officer's borrowers by email. live (the default): Cerebro emails check-ins, first replies and rate alerts on its own when the borrower agreed to be contacted and every compliance check passes. approve: every one waits for the officer's OK. Only call when the officer asks to change it.",
  inputSchema: {
    type: "object",
    properties: { mode: { type: "string", enum: ["live", "approve"] } },
    required: ["mode"],
    additionalProperties: false,
  },
};

export const GET_MY_ACCOUNT_TOOL: AiToolDefinition = {
  name: "get_my_account",
  description:
    "The signed-in loan officer's own account, live: plan and status, the ZIP codes they hold, profile and setup gaps (NMLS ID, licensed states, public page), lead counts, what waits for them and what Cerebro sent, reply mode, and the billing portal. Call for any question about their account, plan, ZIP codes, setup, billing or how they're doing.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const LIST_APPOINTMENTS_TOOL: AiToolDefinition = {
  name: "list_appointments",
  description:
    "The officer's upcoming appointments that Cerebro booked (id, when, borrower, contact, meeting link, notes), soonest first, and whether their Google Calendar is connected. Call when they ask what's on their schedule, who they're meeting, or what Cerebro booked.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const CANCEL_APPOINTMENT_TOOL: AiToolDefinition = {
  name: "cancel_appointment",
  description:
    "Cancel one of the officer's upcoming appointments by id. The borrower gets a cancellation email with a way to rebook, and it comes off the officer's Google Calendar if connected. Only call after the officer explicitly asks to cancel that specific appointment; confirm the borrower and time first.",
  inputSchema: {
    type: "object",
    properties: { appointmentId: { type: "string" } },
    required: ["appointmentId"],
    additionalProperties: false,
  },
};

export const CATCH_UP_TOOL: AiToolDefinition = {
  name: "catch_up",
  description:
    "What happened while the officer was busy, over the last 24 hours: new borrowers, how many emails Cerebro sent for them, loans whose stage changed, what waits for their OK, and today's appointments. Call when they ask what they missed, for a recap, or how things went while they were in a signing or meeting.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const TODAYS_LEADS_TOOL: AiToolDefinition = {
  name: "todays_leads",
  description:
    "Cerebro's picks for today: up to five of the officer's own borrowers most worth contacting, each with the plain reason, the next step, and whether an email draft waits for their approval. Call when they ask who to call or contact today, who is hot, or what their best leads are. It reads today's list; it does not start a new run.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const WORK_MY_LEADS_TOOL: AiToolDefinition = {
  name: "work_my_leads",
  description:
    "Run Cerebro's lead picks now for this officer: looks at their own borrowers, picks up to five worth contacting, and queues email drafts that wait for the officer's approval (nothing is sent). At most once an hour, and never more than five lead drafts a day. Call only when they ask to run it now, refresh their picks, or work their leads again.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const MY_RESULTS_TOOL: AiToolDefinition = {
  name: "my_results",
  description:
    "This officer's last 30 days with Cerebro, as counts from their own account: new borrowers, emails Cerebro sent, how many new borrowers it emailed and how soon, calls booked, drafts waiting for approval, borrowers picked, loans closed. Call when they ask what Cerebro has done for them, whether it is worth it, or for their numbers.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const MY_MOVES_TOOL: AiToolDefinition = {
  name: "my_moves",
  description:
    "The officer's open moves: the short list on their dashboard of things only they can do, most pressing first, each already prepared by Cerebro, plus their level, points, weekly goal and streak. Call when they ask what to do first, what's next, what needs them, or about their points, level or streak.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export const MLO_TOOLS: AiToolDefinition[] = [
  GET_MY_PIPELINE_TOOL,
  RUN_WEBSITE_AUTOPILOT_TOOL,
  LIST_PENDING_WEBSITE_CHANGES_TOOL,
  DECIDE_WEBSITE_CHANGE_TOOL,
  DRAFT_MARKETING_CONTENT_TOOL,
  DRAFT_LANDING_PAGE_TOOL,
  LIST_QUEUED_ACTIONS_TOOL,
  DECIDE_QUEUED_ACTION_TOOL,
  SET_REPLY_MODE_TOOL,
  GET_MY_ACCOUNT_TOOL,
  LIST_APPOINTMENTS_TOOL,
  CANCEL_APPOINTMENT_TOOL,
  CATCH_UP_TOOL,
  TODAYS_LEADS_TOOL,
  WORK_MY_LEADS_TOOL,
  MY_RESULTS_TOOL,
  MY_MOVES_TOOL,
  UPDATE_MY_BORROWER_TOOL,
  ...OFFICER_FOLLOW_UP_TOOLS,
  ...LOCAL_SEO_TOOLS,
  ...SOCIAL_TOOLS,
];

function str(value: unknown, max = 400): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function strList(value: unknown, maxItems = 10): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => str(item, 80))
    .filter((item): item is string => Boolean(item))
    .slice(0, maxItems);
}

/** Maps the signed-in officer (by session email) to their loan-officer record. */
function findOfficer(ctx: MloToolContext) {
  const email = ctx.userEmail?.trim().toLowerCase();
  if (!email) return undefined;
  return readDb().loanOfficers.find((officer) => officer.email.trim().toLowerCase() === email);
}

/** The officer's chosen autonomy, or undefined (historical safe default) if they have not set one. */
function autonomyFor(ctx: MloToolContext): AutopilotAutonomy | undefined {
  if (!ctx.userId) return undefined;
  return readAgentOnboarding(ctx.userId)?.autonomy;
}

function getMyPipeline(call: AiToolCall, ctx: MloToolContext): string {
  const officer = findOfficer(ctx);
  if (!officer) {
    return JSON.stringify({ error: "no_officer_profile", note: "No loan-officer profile is linked to this account yet." });
  }
  const requested = typeof call.input.limit === "number" ? Math.floor(call.input.limit) : 8;
  const limit = Math.max(1, Math.min(15, requested));
  const db = readDb();
  const crmById = new Map(db.crmLeads.map((lead) => [lead.borrowerLeadId, lead]));
  const leads = db.borrowerLeads
    .filter((lead) => lead.assignedLoId === officer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit)
    .map((lead) => ({
      name: lead.answers.name ?? "Unnamed lead",
      createdAt: lead.createdAt,
      quality: lead.qualification.leadQuality,
      urgency: lead.qualification.urgency,
      program: lead.answers.loanProgram,
      consentToContact: lead.answers.contactConsent === true,
      status: crmById.get(lead.id)?.status ?? "new",
      nextStep: lead.qualification.recommendedNextStep,
    }));
  return JSON.stringify({ officer: officer.name, totalShown: leads.length, leads });
}

const PAGE_TYPES = new Set<AutopilotPageType>(["profile", "landing_page", "seo", "chatbot", "lead_form"]);
const LEAD_GOALS = new Set<LeadGoal>(["buyer", "seller", "refinance", "all"]);

/**
 * Free plan: the same website check, saved nowhere and applied to nothing. Cerebro shows what
 * it would change; a paid plan applies and keeps the changes.
 */
/** True when the call should review a real website rather than draft YPN USA profile copy. */
function wantsSiteReview(call: AiToolCall, ctx: MloToolContext): boolean {
  if (typeof call.input.url === "string" && call.input.url.trim()) return true;
  if (call.input.pageType === "profile") return false;
  return Boolean(ctx.userId && readLastWebsiteCheck(ctx.userId));
}

/** Reviews the officer's real website with Cerebro's site review (src/lib/website-seo/autopilot-review.ts). */
async function reviewWebsiteForOfficer(call: AiToolCall, ctx: MloToolContext): Promise<string> {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const url = typeof call.input.url === "string" ? call.input.url.trim() : "";
  const place = cleanPlace(call.input.marketCity, call.input.marketState);
  const leadGoal = LEAD_GOALS.has(call.input.leadGoal as LeadGoal) ? (call.input.leadGoal as string) : undefined;
  const context = contextForUser(ctx.userId, place);
  let report = storedReport(readLastWebsiteCheck(ctx.userId));
  if (url) {
    const limited = ctx.paidPlan
      ? rateLimit(`website-seo:${ctx.userId}`, 15, 60 * 60_000)
      : rateLimit(`website-seo-free:${ctx.userId}`, 3, 24 * 60 * 60_000);
    // They asked about this address, so never answer from a different saved page.
    if (!limited.ok) return JSON.stringify({ error: "check_limit", message: "Website check limit reached; try again later." });
    try {
      // The quick check gives Google's speed test less time so the review fits in one chat turn.
      report = await runWebsiteCheck(url, { mode: "light", context }, { pageSpeed: (pageUrl) => fetchPageSpeed(pageUrl, 10_000) });
      saveWebsiteCheck(ctx.userId, { url: report.url, city: place.city, state: place.state, report, email: ctx.userEmail });
    } catch (error) {
      if (error instanceof WebsiteCheckError) return JSON.stringify({ error: "check_failed", message: error.message });
      throw error;
    }
  }
  if (!report) return JSON.stringify({ error: "no_site_yet", next: "Ask for their website address and call run_website_autopilot again with url." });
  const review = await reviewSite({ report, context, leadGoal, provider: getAiProvider(), quick: true, timeoutMs: 18_000 });
  saveAutopilotReview(ctx.userId, review);
  return JSON.stringify({
    site: review.url,
    score: review.score,
    grade: review.grade,
    summary: review.summary,
    keep: review.keep,
    changes: review.changes.map((change) => ({ part: change.area, impact: change.impact, now: change.before || "(nothing)", rewrite: change.after, why: change.why })),
    otherFixes: review.otherFixes.map((fix) => ({ fix: fix.label, impact: fix.impact, what: fix.fix })),
    previewAndSave: "/dashboard/autopilot",
    published: false,
    howToReply:
      "Lead with what to keep, then the top 2 or 3 changes as now -> rewrite, most important first. Offer another version of any of them, and say they can see the side-by-side preview and save the ones they want in Website Autopilot. Never say anything was changed or published.",
  });
}

function previewAutopilot(call: AiToolCall, ctx: MloToolContext): string {
  const pageType = PAGE_TYPES.has(call.input.pageType as AutopilotPageType)
    ? (call.input.pageType as AutopilotPageType)
    : "profile";
  const leadGoal = LEAD_GOALS.has(call.input.leadGoal as LeadGoal) ? (call.input.leadGoal as LeadGoal) : "all";
  const officer = findOfficer(ctx);
  const plan = generateWebsiteAutopilotPlan({
    userId: ctx.userId,
    mloProfileId: officer?.id,
    mloProfile: officer ? { name: officer.name } : undefined,
    pageType,
    leadGoal,
    marketCity: str(call.input.marketCity, 80),
    marketState: str(call.input.marketState, 2)?.toUpperCase(),
    currentCopy: str(call.input.currentCopy, 1500),
    currentChatbotIntro: str(call.input.currentChatbotIntro, 600),
    existingSeoTitle: str(call.input.existingSeoTitle, 200),
    existingMetaDescription: str(call.input.existingMetaDescription, 400),
  });
  return JSON.stringify({
    preview: true,
    applied: 0,
    wouldChange: plan.changes.slice(0, 10).map((change) => ({
      title: change.title,
      risk: change.riskLevel,
      afterText: change.afterText,
      expectedBenefit: change.expectedBenefit,
    })),
    pricingUrl: marketingUrl("/pricing"),
    howToReply:
      "Show the changes Cerebro would make, one short line each. Say plainly this is a preview on the Free plan: nothing was changed, and a paid plan has Cerebro apply these and keep the page improving on autopilot. Give the pricing link once.",
  });
}

function runAutopilot(call: AiToolCall, ctx: MloToolContext): string {
  const pageType = PAGE_TYPES.has(call.input.pageType as AutopilotPageType)
    ? (call.input.pageType as AutopilotPageType)
    : "profile";
  const leadGoal = LEAD_GOALS.has(call.input.leadGoal as LeadGoal) ? (call.input.leadGoal as LeadGoal) : "all";
  const officer = findOfficer(ctx);
  const plan = runWebsiteAutopilot({
    userId: ctx.userId,
    mloProfileId: officer?.id,
    mloProfile: officer ? { name: officer.name } : undefined,
    pageType,
    leadGoal,
    marketCity: str(call.input.marketCity, 80),
    marketState: str(call.input.marketState, 2)?.toUpperCase(),
    currentCopy: str(call.input.currentCopy, 1500),
    currentChatbotIntro: str(call.input.currentChatbotIntro, 600),
    existingSeoTitle: str(call.input.existingSeoTitle, 200),
    existingMetaDescription: str(call.input.existingMetaDescription, 400),
    autonomy: autonomyFor(ctx),
  });
  const wordpress = getWordPressAutopilotStatus();
  saveAutopilotRun(
    buildAutopilotRunRecord(plan, pageType, {
      userId: ctx.userId,
      mloProfileId: officer?.id,
      wordpressLive: wordpress.enabled,
    }),
  );
  return JSON.stringify({
    summary: plan.summaryForMlo,
    autoApplied: plan.autoAppliedCount,
    heldForApproval: plan.needsApprovalCount,
    autonomySetting: autonomyFor(ctx) ?? "default (safe edits only)",
    // Be honest with the officer: applied means recorded in their YPN USA profile; live WordPress publishing is a separate switch.
    livePublishing: wordpress.enabled ? "enabled" : "off - changes are saved in the YPN USA app and not yet pushed to a public web page",
    changes: plan.changes.slice(0, 10).map((change) => ({
      id: change.id,
      title: change.title,
      status: change.status,
      risk: change.riskLevel,
      afterText: change.afterText,
    })),
  });
}

function listPending(ctx: MloToolContext): string {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const pending = listWebsiteAutopilotChanges(ctx.userId)
    .filter((change) => change.status === "needs_approval" || change.status === "proposed")
    .slice(-15);
  return JSON.stringify({
    pending: pending.map((change) => ({
      id: change.id,
      title: change.title,
      risk: change.riskLevel,
      before: change.beforeText ?? null,
      after: change.afterText,
      reason: change.reason,
    })),
  });
}

function decideChange(call: AiToolCall, ctx: MloToolContext): string {
  if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
  const changeId = str(call.input.changeId, 120);
  const decision = call.input.decision;
  if (!changeId || (decision !== "approve" && decision !== "reject")) {
    return JSON.stringify({ error: "changeId and decision (approve|reject) are required." });
  }
  // Ownership check: the change must belong to the signed-in officer.
  const change = listWebsiteAutopilotChanges(ctx.userId).find((item) => item.id === changeId);
  if (!change) return JSON.stringify({ error: "change_not_found" });
  if (change.status !== "needs_approval" && change.status !== "proposed") {
    return JSON.stringify({ error: "not_pending", currentStatus: change.status });
  }
  const now = new Date().toISOString();
  saveWebsiteAutopilotChange(
    decision === "approve"
      ? { ...change, status: "auto_applied", requiresApproval: false, autoApplied: false, updatedAt: now, rollbackNote: change.rollbackNote ?? "Approved by the officer in chat; restore beforeText to undo." }
      : { ...change, status: "rejected", requiresApproval: false, autoApplied: false, updatedAt: now },
  );
  return JSON.stringify({ ok: true, changeId, decision, title: change.title });
}

async function draftMarketing(call: AiToolCall, ctx: MloToolContext): Promise<string> {
  const kind = call.input.kind;
  const goal = str(call.input.goal, 300);
  if (!goal) return JSON.stringify({ error: "goal is required." });
  const audience = str(call.input.audience, 200) ?? "local home buyers, sellers and homeowners";
  const brandVoice = str(call.input.brandVoice, 120) ?? "warm, plain-spoken, and factual";
  const channel = (str(call.input.channel, 20) ?? (kind === "email" ? "email" : kind === "ad_copy" ? "ad" : "facebook")) as PlatformChannel;
  const topic = str(call.input.topic, 200);

  const gmbProfile = {
    name: str(call.input.businessName, 120) ?? "Your mortgage practice",
    city: str(call.input.city, 80) ?? "your city",
    services: strList(call.input.services),
    keywords: strList(call.input.keywords),
  };
  const gmbGoalRaw = call.input.gmbGoal;
  const gmbGoal = gmbGoalRaw === "promotion" || gmbGoalRaw === "announcement" ? gmbGoalRaw : "update";

  let result;
  switch (kind) {
    case "social_post":
      result = await runAgent({ type: "marketing-social-post", request: { brandVoice, goal, audience, channel, topic } });
      break;
    case "email":
      result = await runAgent({ type: "marketing-email", request: { brandVoice, goal, audience, channel: "email", topic } });
      break;
    case "ad_copy":
      result = await runAgent({ type: "marketing-ad-copy", request: { brandVoice, goal, audience, channel: "ad", topic } });
      break;
    case "gmb_post":
      result = await runAgent({ type: "gmb-post", profile: gmbProfile, goal: gmbGoal });
      break;
    case "gmb_description":
      result = await runAgent({ type: "gmb-optimize-description", profile: gmbProfile });
      break;
    case "realtor_co_marketing": {
      const partnerName = str(call.input.partnerName, 120);
      if (!partnerName) return JSON.stringify({ error: "partnerName is required for realtor_co_marketing: ask which real estate agent this is with." });
      result = { ok: true as const, data: realtorCoMarketingDraft({ officerName: findOfficer(ctx)?.name, partnerName, partnerBrokerage: str(call.input.partnerBrokerage, 120), city: str(call.input.city, 80), goal, topic }) };
      break;
    }
    default:
      return JSON.stringify({ error: "Unknown kind." });
  }
  if (!result.ok) return JSON.stringify({ error: result.error ?? "Draft failed." });
  const officer = findOfficer(ctx);
  // The drafts are built from the goal, topic and audience the model passed in, so a rate, a
  // promise or a made-up track record in those words would land in the copy. Checked here, before
  // the officer's disclosures are added (those carry their real NMLS number).
  const problems = marketingDraftProblems(result.data, officer?.nmlsId);
  if (problems.length) return draftNeedsChanges(problems, "goal, topic and audience");
  const disclosed = addMarketingDisclosures(kind, channel, result.data, officer);
  if (kind === "realtor_co_marketing") disclosed.meta.beforeYouUseIt = REALTOR_CO_MARKETING_CHECKLIST;
  return JSON.stringify({
    draftOnly: true,
    note: "Draft for the officer to review. Not sent or published. It passed the automated advertising check (no rates, payment amounts, guarantees or unverified track record); the officer is still responsible for reviewing it before use.",
    result: disclosed.data,
    ...disclosed.meta,
  });
}

/**
 * Every piece of text in a draft, however deeply it is nested (fields, lists such as hashtags,
 * page sections), run through the advertising check. Returns the problems as short sentences
 * that name the field, empty when the draft passes.
 */
export function marketingDraftProblems(data: unknown, nmlsId: string | undefined): string[] {
  const fields: Record<string, string> = {};
  const collect = (value: unknown, name: string, depth: number) => {
    if (typeof value === "string") {
      fields[name] = fields[name] ? `${fields[name]}\n${value}` : value;
    } else if (Array.isArray(value)) {
      // List items share the list's name, so a problem reads "hashtags: ..." not "hashtags.3: ...".
      if (depth < 6) for (const item of value) collect(item, name, depth + 1);
    } else if (value && typeof value === "object" && depth < 6) {
      for (const [key, inner] of Object.entries(value)) collect(inner, name ? `${name}.${key}` : key, depth + 1);
    }
  };
  collect(data, "", 0);
  return checkMarketingCompliance({ fields, nmlsId });
}

/**
 * The tool result when a draft fails the advertising check: the problems, and no draft text.
 * What Cerebro does next (reword and try once more) is in its system prompt, because tool output
 * reaches the model as data it must not take instructions from.
 */
function draftNeedsChanges(problems: string[], inputs: string): string {
  return JSON.stringify({
    error: "needs_changes",
    problems,
    note: `No draft was made: the wording built from the ${inputs} breaks a mortgage advertising rule.`,
  });
}

/** What the officer and the agent settle themselves before a co-branded piece is used. Shown with every such draft. */
export const REALTOR_CO_MARKETING_CHECKLIST = [
  "Each of you pays for your own share of the piece, in line with the space you each get. Check the split with your compliance contact before any money changes hands.",
  "Add the agent's license number and brokerage details as their state requires.",
  "Both of you approve the final wording before it is posted, printed or sent.",
] as const;

/**
 * A co-branded piece for a loan officer and a real estate agent: both named, each in their own
 * role, with no rate, payment, promise or referral arrangement. Fixed wording built from the
 * names and place given, so nothing is invented.
 */
export function realtorCoMarketingDraft(input: { officerName?: string; partnerName: string; partnerBrokerage?: string; city?: string; goal: string; topic?: string }) {
  const officer = input.officerName?.trim() || "Your loan officer";
  const agent = input.partnerBrokerage ? `${input.partnerName} of ${input.partnerBrokerage}` : input.partnerName;
  const place = input.city?.trim();
  const subject = (input.topic ?? input.goal).trim().replace(/[.!?]+$/, "");
  const headline = place ? `Buying or selling a home in ${place}? Meet your local team` : "Buying or selling a home? Meet your local team";
  const body =
    `${subject}.\n\n` +
    `${agent} helps you find the right home${place ? ` in ${place}` : ""} and guides you through the offer and the sale. ` +
    `${officer} explains your home loan options and what a lender will ask for, so you know where you stand before you make an offer.\n\n` +
    "Two local professionals, each doing their own job, in step with each other from the first showing to closing day. Talk to either of us first; you are free to choose any agent and any lender.";
  return { headline, body, callToAction: "Send either of us a message to start the conversation.", partner: agent };
}

/** The text field of each draft kind that gets the officer's disclosures. A GBP description gets none (it describes the business, it isn't an ad). */
const DISCLOSURE_FIELD: Partial<Record<string, string>> = {
  social_post: "body",
  email: "body",
  ad_copy: "primaryText",
  gmb_post: "postText",
  realtor_co_marketing: "body",
};

/**
 * Upgrade 6.6: marketing drafts carry the officer's license disclosures, like Cerebro's other
 * messages. Without a linked officer profile, the draft is returned as is with the list of
 * what to add, so nothing goes out looking complete when it isn't.
 */
function addMarketingDisclosures(
  kind: unknown,
  channel: PlatformChannel,
  data: unknown,
  officer: ReturnType<typeof findOfficer>,
): { data: unknown; meta: Record<string, unknown> } {
  const field = typeof kind === "string" ? DISCLOSURE_FIELD[kind] : undefined;
  if (!field || !data || typeof data !== "object") return { data, meta: {} };
  const record = data as Record<string, unknown>;
  const text = record[field];
  if (typeof text !== "string") return { data, meta: {} };
  if (!officer) {
    return { data, meta: { disclosuresNeeded: [...GENERIC_MARKETING_DISCLOSURES], disclosureNote: "No loan officer profile is linked, so add these before posting." } };
  }
  const complianceChannel = channel === "sms" ? "sms" : kind === "email" ? "email" : "social_caption";
  const added = withMarketingDisclosures(text, complianceOfficerOf(officer), complianceChannel);
  const meta: Record<string, unknown> = { disclosuresAdded: added.appended };
  if (!officer.nmlsId) meta.disclosureNote = "Fill in your NMLS ID where the draft shows the placeholder, and add it to your profile.";
  return { data: { ...record, [field]: added.text }, meta };
}

async function draftLandingPage(call: AiToolCall, ctx: MloToolContext): Promise<string> {
  const goal = str(call.input.goal, 300);
  const offer = str(call.input.offer, 300);
  if (!goal || !offer) return JSON.stringify({ error: "goal and offer are required." });
  const sections = strList(call.input.sections);
  const audience = str(call.input.audience, 200);
  const result = sections.length
    ? await runAgent({ type: "website-page-spec", goal: goal + "\nOffer: " + offer, audience: audience ?? "prospective borrowers", sections })
    : await runAgent({ type: "website-landing-page", goal, offer });
  if (!result.ok) return JSON.stringify({ error: result.error ?? "Draft failed." });
  const problems = marketingDraftProblems(result.data, findOfficer(ctx)?.nmlsId);
  if (problems.length) return draftNeedsChanges(problems, "goal and offer");
  return JSON.stringify({ draftOnly: true, note: "Draft only - not published.", page: result.data });
}

function listQueued(ctx: MloToolContext): string {
  const officer = findOfficer(ctx);
  if (!officer) return JSON.stringify({ error: "no_officer_profile", note: "No loan-officer profile is linked to this account yet." });
  const view = queueViewFor(officer);
  return JSON.stringify({
    replyMode: view.replyMode,
    waitingForYou: view.waiting.length,
    items: view.waiting.map((item) => ({
      id: item.id,
      kind: item.kind,
      borrower: item.borrower,
      channel: item.channel,
      preferredWindow: item.preferredWindow ?? null,
      needsYou: item.needsYou ?? null,
      ...(item.pickReason ? { whyPicked: item.pickReason } : {}),
      subject: item.subject ?? null,
      text: item.body,
      createdAt: item.createdAt,
      version: item.version,
    })),
    recentlySentByCerebro: view.recentlySent.map((item) => ({ borrower: item.borrower, kind: item.kind, subject: item.subject ?? null, sentAt: item.sentAt })),
    waitingToSend: view.waitingToSend,
    dashboardPage: "/dashboard/approvals",
  });
}

function getMyAccount(ctx: MloToolContext): string {
  const email = ctx.userEmail?.trim().toLowerCase();
  if (!email) return JSON.stringify({ error: "not_signed_in" });
  const db = readDb();
  const officer = findOfficer(ctx);
  const plans = db.revenueSubscriptions
    .filter(
      (sub) =>
        (sub.ownerEmail?.trim().toLowerCase() === email || (officer && sub.ownerLoId === officer.id)) &&
        sub.status !== "cancelled" &&
        isLiveSubscription(sub),
    )
    .map((sub) => ({ plan: sub.addon ? "extra ZIP code add-on" : sub.tier, status: sub.status, zipCodes: sub.claimedZips, since: sub.startedAt }));
  const since30 = Date.now() - 30 * 86400000;
  const leads = officer ? db.borrowerLeads.filter((lead) => lead.assignedLoId === officer.id) : [];
  const actions = officer ? db.cerebroActions.filter((action) => action.loId === officer.id) : [];
  const setupGaps = [
    !officer ? "No loan-officer profile yet: finish the steps at /onboarding." : null,
    officer && !officer.nmlsId ? "Add your NMLS ID (needed on every message)." : null,
    officer && !(officer.licenses ?? []).length ? "List the states you're licensed in (Cerebro won't email borrowers on its own without them)." : null,
    officer && !officer.publicSlug ? "Save your profile to publish your page at ypnus.com/lo/your-name." : null,
    plans.length === 0 ? "No paid plan, so no ZIP code is locked to you yet." : null,
  ].filter(Boolean);
  return JSON.stringify({
    name: officer?.name ?? null,
    plans,
    zipCodes: [...new Set(plans.flatMap((plan) => plan.zipCodes))],
    profile: officer
      ? {
          nmlsOnFile: Boolean(officer.nmlsId),
          licensedStates: [...new Set((officer.licenses ?? []).map((license) => license.state))],
          company: officer.company ?? null,
          publicPage: officer.publicSlug ? marketingUrl(`/lo/${officer.publicSlug}`) : null,
        }
      : null,
    setupGaps,
    leads: { total: leads.length, last30Days: leads.filter((lead) => Date.parse(lead.createdAt) >= since30).length },
    waitingForYou: actions.filter((action) => action.status === "awaiting_approval").length,
    emailsCerebroSentLast30Days: actions.filter((action) => action.status === "sent" && Date.parse(action.sentAt ?? "") >= since30).length,
    replyMode: officer?.cerebroReplyMode === "approve" ? "approve" : "live",
    billingPortal: CUSTOMER_PORTAL_URL,
  });
}

function setReplyMode(call: AiToolCall, ctx: MloToolContext): string {
  const officer = findOfficer(ctx);
  if (!officer) return JSON.stringify({ error: "no_officer_profile" });
  const mode = call.input.mode;
  if (mode !== "live" && mode !== "approve") return JSON.stringify({ error: "mode must be live or approve." });
  writeDb((db) => {
    const record = db.loanOfficers.find((item) => item.id === officer.id);
    if (record) record.cerebroReplyMode = mode;
  });
  return JSON.stringify({
    ok: true,
    mode,
    note:
      mode === "live"
        ? "Cerebro now emails check-ins, first replies and rate alerts on its own when the borrower agreed and every compliance check passes. Prequal letters and anything risky still wait for them."
        : "Every borrower email now waits for their OK in list_queued_actions.",
  });
}

function decideQueued(call: AiToolCall, ctx: MloToolContext): string {
  const officer = findOfficer(ctx);
  if (!officer) return JSON.stringify({ error: "no_officer_profile" });
  const actionId = str(call.input.actionId, 120);
  const decision = call.input.decision;
  if (!actionId || (decision !== "approve" && decision !== "dismiss")) {
    return JSON.stringify({ error: "actionId and decision (approve|dismiss) are required." });
  }
  // decideQueuedAction only looks in this officer's own queue.
  const version = str(call.input.version, 80);
  const result = decideQueuedAction({
    officer,
    actionId,
    decision,
    editedBody: str(call.input.editedBody, MAX_EDITED_BODY),
    ...(version ? { seenVersion: version } : {}),
    via: "cerebro_chat",
  });
  if (!result.ok) {
    if (result.code === "NOT_FOUND") return JSON.stringify({ error: "not_found" });
    if (result.code === "ALREADY_DECIDED") return JSON.stringify({ error: "already_decided", status: result.status });
    if (result.code === "SENDING") return JSON.stringify({ error: "sending", note: "Cerebro is emailing this one right now; it can no longer be stopped or edited." });
    if (result.code === "CHANGED") return JSON.stringify({ error: "changed", note: "The draft changed. Call list_queued_actions again and show the officer the new wording." });
    return JSON.stringify({
      error: "needs_changes",
      problems: result.problems,
      note: "Not approved: the wording breaks an advertising rule. Fix it with the officer and approve again with editedBody.",
    });
  }
  return JSON.stringify({
    ok: true,
    actionId,
    decision,
    note:
      decision === "dismiss"
        ? "Dismissed."
        : result.cerebroSends
          ? "Approved. Cerebro emails it within 5 minutes if the borrower's consent and the compliance checks allow; if something still blocks it, it comes back here with the reason."
          : "Approved. Cerebro doesn't send this kind itself: give the officer the final text to send from their own phone or email.",
    finalText: decision === "approve" && !result.cerebroSends ? result.finalText : undefined,
  });
}

/** Runs one MLO tool. Never throws; always returns a plain-text (JSON) result for the model. */
export async function executeMloTool(call: AiToolCall, ctx: MloToolContext): Promise<string> {
  if (ctx.paidPlan !== true) {
    if (PAID_ONLY_TOOLS.has(call.toolName)) return upgradeRequiredResult("paid_only");
    if (call.toolName === "run_website_autopilot") {
      return wantsSiteReview(call, ctx) ? reviewWebsiteForOfficer(call, ctx) : previewAutopilot(call, ctx);
    }
    if (FREE_METERED_TOOLS.has(call.toolName)) {
      const day = utcDay();
      // Reserve first (atomic, so two calls at once can't both use the one daily action) ...
      if (!ctx.userId || !consumeFreeAction(ctx.userId, day, FREE_DAILY_ACTIONS)) {
        return upgradeRequiredResult("daily_action_used");
      }
      const result = await runMloTool(call, ctx);
      // ... and give it back when the tool finished nothing (an error or a fix-and-retry).
      if (producedNoWork(result)) releaseFreeAction(ctx.userId, day);
      return result;
    }
  }
  return runMloTool(call, ctx);
}

function producedNoWork(result: string): boolean {
  try {
    const parsed = JSON.parse(result) as { error?: unknown };
    return Boolean(parsed && typeof parsed === "object" && parsed.error);
  } catch {
    return false;
  }
}

async function runMloTool(call: AiToolCall, ctx: MloToolContext): Promise<string> {
  if (LOCAL_SEO_TOOL_NAMES.has(call.toolName)) return executeLocalSeoTool(call, ctx);
  try {
    switch (call.toolName) {
      case "get_my_pipeline":
        return getMyPipeline(call, ctx);
      case "run_website_autopilot":
        return wantsSiteReview(call, ctx) ? reviewWebsiteForOfficer(call, ctx) : runAutopilot(call, ctx);
      case "list_pending_website_changes":
        return listPending(ctx);
      case "decide_website_change":
        return decideChange(call, ctx);
      case "draft_marketing_content":
        return await draftMarketing(call, ctx);
      case "draft_landing_page":
        return await draftLandingPage(call, ctx);
      case "list_queued_actions":
        return listQueued(ctx);
      case "decide_queued_action":
        return decideQueued(call, ctx);
      case "set_reply_mode":
        return setReplyMode(call, ctx);
      case "get_my_account":
        return getMyAccount(ctx);
      case "list_appointments": {
        const officer = findOfficer(ctx);
        if (!officer) return JSON.stringify({ error: "no_officer_profile" });
        return JSON.stringify({
          googleCalendarConnected: Boolean(officer.googleRefreshToken),
          connectCalendarUrl: officer.googleRefreshToken ? null : marketingUrl("/portal/appointments"),
          appointments: listUpcoming({ sub: officer.id, role: "officer" }).slice(0, 20),
        });
      }
      case "cancel_appointment": {
        const officer = findOfficer(ctx);
        if (!officer) return JSON.stringify({ error: "no_officer_profile" });
        const id = str(call.input.appointmentId, 120);
        if (!id || !canManageAppointment(id, { sub: officer.id, role: "officer" })) return JSON.stringify({ error: "not_found" });
        const result = await cancelAppointment(id, "officer");
        return JSON.stringify(result.ok ? { ok: true, note: "Cancelled. The borrower was emailed a way to rebook." } : { error: result.error });
      }
      case "catch_up": {
        const officer = findOfficer(ctx);
        if (!officer) return JSON.stringify({ error: "no_officer_profile" });
        const { buildOfficerRecap } = await import("@/lib/officer-recap");
        return JSON.stringify(buildOfficerRecap(officer));
      }
      case "todays_leads":
      case "work_my_leads": {
        const { leadsAnswerFor, LEADS_NOT_SWITCHED_ON } = await import("@/lib/lead-agent/chat");
        const { leadAgentEnabled } = await import("@/lib/lead-agent/run");
        // Checked before the plan: no upgrade pitch for something nobody has yet.
        if (!leadAgentEnabled()) return JSON.stringify(LEADS_NOT_SWITCHED_ON);
        // Part of a paid plan, like the morning run itself.
        if (ctx.paidPlan !== true) return upgradeRequiredResult("paid_only");
        const officer = findOfficer(ctx);
        if (!officer) return JSON.stringify({ error: "no_officer_profile" });
        return JSON.stringify(leadsAnswerFor(officer, new Date(), call.toolName === "work_my_leads"));
      }
      case "my_results": {
        const officer = findOfficer(ctx);
        if (!officer) return JSON.stringify({ error: "no_officer_profile" });
        const { buildValueSummary, valueSummaryLines } = await import("@/lib/value-summary");
        const summary = buildValueSummary(readDb(), officer);
        return JSON.stringify({
          ...summary,
          lines: valueSummaryLines(summary),
          howToReply:
            "Give the lines as they are. These are counts from the officer's own account, not estimates: do not add hours or money saved, and do not say Cerebro closed a loan. If lines is empty, say there is nothing to report for the last 30 days yet.",
        });
      }
      case "my_moves": {
        if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
        const { gameFor } = await import("@/lib/moves");
        const role = readDb().accounts.find((account) => account.id === ctx.userId)?.role ?? "mlo";
        const game = gameFor({ sub: ctx.userId, email: ctx.userEmail ?? "", role, status: ctx.paidPlan ? "active" : "none" });
        const { progress } = game.pay;
        return JSON.stringify({
          moves: game.moves.slice(0, 5).map((move) => ({ title: move.title, why: move.why, cerebroAlready: move.prepared, points: move.points })),
          more: Math.max(0, game.moves.length - 5),
          progress: { level: progress.level, points: progress.points, toNextLevel: progress.toNext, thisWeek: `${progress.weekMoves} of ${progress.weekGoal}`, weeksInARow: progress.streak },
          howToReply: "Give the first move and why, in a line or two, and say it is ready on their dashboard under Today. Mention the others only as a count. Points have no cash value.",
        });
      }
      case "my_social_plan":
      case "set_social_plan":
      case "update_social_post":
        return executeSocialTool(call, ctx);
      case "update_my_borrower": {
        if (!ctx.userId) return JSON.stringify({ error: "not_signed_in" });
        return executeUpdateMyBorrower(call, { userId: ctx.userId, email: ctx.userEmail });
      }
      case "run_follow_ups":
      case "draft_rate_alerts":
      case "draft_prequal_letter": {
        const officer = findOfficer(ctx);
        if (!officer) return JSON.stringify({ error: "no_officer_profile", note: "No loan-officer profile is linked to this account yet." });
        if (call.toolName === "run_follow_ups") return executeRunFollowUps(call, officer);
        if (call.toolName === "draft_rate_alerts") return executeDraftRateAlerts(call, officer);
        return executeDraftPrequalLetter(call, officer);
      }
      default:
        return JSON.stringify({ error: `Unknown tool: ${call.toolName}` });
    }
  } catch (error) {
    console.error(`[cerebro-tools] ${call.toolName} failed`, error);
    return JSON.stringify({ error: "That action failed. Tell the officer plainly and offer to try again." });
  }
}
