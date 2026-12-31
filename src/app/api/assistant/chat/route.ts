import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { chatHandledBy, chatHandlerName, countUserMessagesToday, dailyMessageLimit, runAssistantTurn, transcriptForSession } from "@/lib/ai/chat-agent";
import { appendAudit, newAuditId, promptHash, promptPreview } from "@/lib/cerebro/auditLogger";
import { cerebroPaused, loadContextConfig } from "@/lib/cerebro/configLoader";
import { estimateTokens } from "@/lib/cerebro/model";
import { planFirstStep } from "@/lib/cerebro/offlinePlanner";
import { estimateCostUsd } from "@/lib/cerebro/orchestrator";
import { governedCerebroEnabled, runGovernedTurn } from "@/lib/cerebro/service";
import { cerebroTierFor } from "@/lib/cerebro/sessionContext";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { emitCerebroPrompt } from "@/lib/events/app-events";
import { takeDailyBudget } from "@/lib/daily-budget";
import { readChatSession } from "@/lib/db";
import { agentShareOffer } from "@/lib/partner-agents";
import { isRecord, jsonError, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { parseLang, type Lang } from "@/lib/lang";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import type { AssistantMode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODES = new Set<AssistantMode>(["public_site", "mlo_dashboard", "lead_qualification"]);
const MAX_MESSAGE_LENGTH = 4000;
const MAX_SESSION_ID_LENGTH = 160;
/** A 4000-character message plus the other fields fits easily; anything larger is refused unread. */
const MAX_BODY_BYTES = 32 * 1024;
const DAY_MS = 24 * 60 * 60_000;
/** Anonymous chats (the site widget, a loan officer's page) are paid model calls with no sign-in. */
const ANON_DAILY_MESSAGES_PER_VISITOR = 50;
const DEFAULT_ANON_DAILY_MESSAGES = 5000;
/** New chats one visitor can open on one loan officer's page in an hour: each one alerts the officer. */
const NEW_OFFICER_CHATS_PER_HOUR = 5;

function anonDailyCap(): number {
  const configured = Number.parseInt(process.env.ASSISTANT_ANON_DAILY_CAP ?? "", 10);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_ANON_DAILY_MESSAGES;
}

/** Daily budgets for chats with no sign-in: one per visitor, one shared by everyone. Null to continue. */
function anonymousBudgetExceeded(request: Request, newOfficerChat: string | undefined) {
  const caller = clientKey(request);
  const TOO_MANY = "Too many assistant messages. Please try again later.";
  if (newOfficerChat) {
    const opened = rateLimit(`assistant-new-chat:${caller}:${newOfficerChat.toLowerCase()}`, NEW_OFFICER_CHATS_PER_HOUR, 60 * 60_000);
    if (!opened.ok) return jsonError(TOO_MANY, 429, "RATE_LIMITED", { headers: { "Retry-After": String(opened.retryAfter) } });
  }
  const visitor = rateLimit(`assistant-anon-day:${caller}`, ANON_DAILY_MESSAGES_PER_VISITOR, DAY_MS);
  if (!visitor.ok) return jsonError(TOO_MANY, 429, "RATE_LIMITED", { headers: { "Retry-After": String(visitor.retryAfter) } });
  // The shared daily total is kept on disk, so a restart or deploy does not hand out a fresh budget.
  const overall = takeDailyBudget("assistant-anon", anonDailyCap());
  if (!overall.ok) {
    return jsonError("The assistant is busy right now. Please try again later.", 429, "RATE_LIMITED", {
      headers: { "Retry-After": String(overall.retryAfter) },
    });
  }
  return null;
}

interface ChatRequestBody {
  mode: AssistantMode;
  message: string;
  sessionId?: string;
  funnelSource?: string;
  /** Loan officer page slug, for borrower chats on /lo/[slug]. */
  officerSlug?: string;
  /** The language the visitor picked in a borrower-facing chat. */
  language?: Lang;
  /** The listing form open on the free listings page, so Cerebro answers about that step. */
  listingStep?: { site: string; label?: string };
}

function optionalString(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function validateBody(
  data: unknown,
): { ok: true; body: ChatRequestBody } | { ok: false; error: string; code: string } {
  if (!isRecord(data)) {
    return { ok: false, error: "Request body must be a JSON object.", code: "INVALID_BODY" };
  }

  const mode = typeof data.mode === "string" ? (data.mode as AssistantMode) : undefined;
  if (!mode || !MODES.has(mode)) {
    return { ok: false, error: "mode must be one of public_site, mlo_dashboard, lead_qualification.", code: "INVALID_MODE" };
  }

  const message = optionalString(data.message, MAX_MESSAGE_LENGTH);
  if (!message) {
    return { ok: false, error: "message is required.", code: "MISSING_MESSAGE" };
  }

  const step = mode === "mlo_dashboard" && isRecord(data.listingStep) ? data.listingStep : undefined;
  const listingSite = step ? optionalString(step.site, 40) : undefined;

  return {
    ok: true,
    body: {
      mode,
      message,
      sessionId: optionalString(data.sessionId, MAX_SESSION_ID_LENGTH),
      funnelSource: optionalString(data.funnelSource, 160),
      officerSlug: mode === "lead_qualification" ? optionalString(data.officerSlug, 120) : undefined,
      language: mode === "mlo_dashboard" ? undefined : parseLang(data.language),
      ...(listingSite ? { listingStep: { site: listingSite, label: optionalString(step?.label, 120) } } : {}),
    },
  };
}

/** A one-way, salted hash of the caller's network address: the Free visitor cap counts devices, never stores addresses. */
function visitorKeyFor(request: Request): string {
  const salt = process.env.SESSION_SECRET?.trim() || "ypnus-visitor";
  return createHash("sha256").update(`${salt}:${clientKey(request)}`).digest("hex").slice(0, 32);
}

export async function POST(request: Request) {
  const limited = rateLimit(`assistant:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) {
    return jsonError("Too many assistant messages — please slow down and try again shortly.", 429, "RATE_LIMITED");
  }

  try {
    const parsed = await parseJsonBodyLimited(request, MAX_BODY_BYTES);
    if (!parsed.ok) return jsonError(parsed.error, parsed.code === "BODY_TOO_LARGE" ? 413 : 400, parsed.code ?? "INVALID_JSON");

    const validated = validateBody(parsed.data);
    if (!validated.ok) return jsonError(validated.error, 400, validated.code);

    const { mode, message, sessionId, funnelSource, officerSlug, language, listingStep } = validated.body;

    let userId: string | undefined;
    let userEmail: string | undefined;
    let paidPlan: boolean | undefined;
    let dashboardSession: Awaited<ReturnType<typeof getSession>> = null;
    if (mode === "mlo_dashboard") {
      const session = await getSession();
      if (!session) return jsonError("Sign in to use the dashboard assistant.", 401, "UNAUTHENTICATED");
      dashboardSession = session;
      const cerebroContext = loadContextConfig();
      // The kill switch (config/cerebro/cerebro-context.json) stops the dashboard assistant before any model call.
      if (cerebroContext.killSwitch.enabled) {
        return jsonError(cerebroContext.killSwitch.fallbackMessage, 503, "MAINTENANCE");
      }
      // A request to change something (lock or release a ZIP code, change plan, send a text) never
      // reaches the free-form assistant: it goes through the governed pipeline, which can only
      // propose it on an approval card. Off until CEREBRO_ADLC_ENABLED=true.
      if (governedCerebroEnabled()) {
        const intended = planFirstStep(message).toolCalls[0]?.name;
        if (intended && cerebroContext.toolRegistry[intended]?.mode === "hitl_required") {
          const governed = await runGovernedTurn(session, message);
          const { httpStatus, reply, code, ...cerebro } = governed;
          if (httpStatus >= 400) return NextResponse.json({ ok: false, error: reply, code, cerebro }, { status: httpStatus });
          return NextResponse.json({ ok: true, sessionId: sessionId ?? "", reply, capturedFields: {}, status: "active", providerConfigured: true, cerebro });
        }
      }
      userId = session.sub;
      userEmail = session.email;
      paidPlan = session.role === "admin" || isPaidEntitlement(resolveEntitlement(session));
      emitCerebroPrompt(userId);
    } else {
      // A session id only counts as a continuation when that chat exists: an unknown id starts a
      // new chat (see loadOrCreateSession), so it is charged as one.
      const continuing = sessionId ? readChatSession(sessionId)?.mode === mode : false;
      const overBudget = anonymousBudgetExceeded(request, continuing ? undefined : officerSlug);
      if (overBudget) return overBudget;
    }

    const turnStartedAt = Date.now();
    const result = await runAssistantTurn({
      mode,
      visitorKey: mode === "public_site" ? visitorKeyFor(request) : undefined,
      sessionId,
      userId,
      userEmail,
      paidPlan,
      funnelSource,
      officerSlug,
      language,
      listingStep,
      userMessage: message,
      ipAddress: clientKey(request),
      // Kill switch on: public and borrower chats still save the message (and alert the officer)
      // but make no model call. The dashboard assistant already stopped above with its own message.
      modelPaused: cerebroPaused(),
    });

    // Lead scores, summaries and lead ids are for the loan officer, never a visitor's browser.
    // The dashboard (and an admin previewing the borrower chat) still get them.
    const { summary, leadScore, recommendedAction, borrowerLeadId, crmLeadId, replyMessageId, ...publicResult } = result;
    void replyMessageId; // Only for channels that deliver the reply themselves.

    // Governed extras for the dashboard: an audit entry for this turn (so it can be rated) and the
    // day's remaining messages. A logging failure never fails the chat.
    let cerebro: Record<string, unknown> | undefined;
    if (dashboardSession && userId && governedCerebroEnabled()) {
      try {
        const auditId = newAuditId();
        const promptTokens = estimateTokens(message);
        const completionTokens = estimateTokens(result.reply);
        const { tier } = cerebroTierFor(dashboardSession);
        await appendAudit({
          id: auditId,
          timestamp: new Date(turnStartedAt).toISOString(),
          configVersion: loadContextConfig().configVersion,
          userId,
          tier,
          inputPromptHash: promptHash(message),
          inputPromptPreview: promptPreview(message),
          toolsProposed: [],
          toolsExecuted: [],
          hitlStatus: "none",
          promptTokens,
          completionTokens,
          estimatedCostUsd: estimateCostUsd(process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5", promptTokens, completionTokens),
          latencyMs: Date.now() - turnStartedAt,
          feedback: null,
        });
        const dailyCap = dailyMessageLimit(Boolean(paidPlan));
        const usedToday = countUserMessagesToday(userId);
        cerebro = { status: "ok", auditId, citations: [], trace: [], quota: { tier, dailyCap, usedToday, remainingToday: Math.max(0, dailyCap - usedToday) } };
      } catch (error) {
        logApiError("/api/assistant/chat audit", error);
      }
    }
    const internalAllowed = mode === "mlo_dashboard" || (await getSession())?.role === "admin";
    return NextResponse.json({
      ok: true,
      ...publicResult,
      ...(mode === "lead_qualification" ? { agentShare: agentShareOffer(readChatSession(result.sessionId)) } : {}),
      ...(cerebro ? { cerebro } : {}),
      ...(internalAllowed ? { summary, leadScore, recommendedAction, borrowerLeadId, crmLeadId } : {}),
    });
  } catch (error) {
    logApiError("/api/assistant/chat", error);
    return jsonError("The assistant is temporarily unavailable. Please try again.", 500, "ASSISTANT_FAILED");
  }
}

/**
 * GET /api/assistant/chat?mode=…&sessionId=… — the saved transcript, so the chat can show
 * earlier messages after a reload. Dashboard transcripts are returned only to the signed-in
 * user who owns them; an unknown or foreign session returns an empty list.
 */
export async function GET(request: Request) {
  const limited = rateLimit(`assistant-history:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) {
    return jsonError("Too many requests — please slow down and try again shortly.", 429, "RATE_LIMITED");
  }
  try {
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") as AssistantMode | null;
    if (!mode || !MODES.has(mode)) {
      return jsonError("mode must be one of public_site, mlo_dashboard, lead_qualification.", 400, "INVALID_MODE");
    }
    const sessionId = optionalString(url.searchParams.get("sessionId"), MAX_SESSION_ID_LENGTH);
    if (!sessionId) return NextResponse.json({ ok: true, messages: [] });

    let userId: string | undefined;
    if (mode === "mlo_dashboard") {
      const session = await getSession();
      if (!session) return jsonError("Sign in to use the dashboard assistant.", 401, "UNAUTHENTICATED");
      userId = session.sub;
    }
    const messages = transcriptForSession({ sessionId, mode, userId });
    return NextResponse.json({
      ok: true,
      messages,
      ...(mode === "lead_qualification" && messages.length > 0
        ? { handledBy: chatHandledBy(sessionId), handlerName: chatHandlerName(sessionId), agentShare: agentShareOffer(readChatSession(sessionId)) }
        : {}),
    });
  } catch (error) {
    logApiError("/api/assistant/chat GET", error);
    return jsonError("Couldn't load the conversation.", 500, "ASSISTANT_HISTORY_FAILED");
  }
}
