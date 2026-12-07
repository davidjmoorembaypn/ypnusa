import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { chatHandledBy, chatHandlerName, runAssistantTurn, transcriptForSession } from "@/lib/ai/chat-agent";
import { isPaidEntitlement, resolveEntitlement } from "@/lib/entitlements";
import { emitCerebroPrompt } from "@/lib/events/app-events";
import { readChatSession } from "@/lib/db";
import { isRecord, jsonError, logApiError, parseJsonBody } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import type { AssistantMode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODES = new Set<AssistantMode>(["public_site", "mlo_dashboard", "lead_qualification"]);
const MAX_MESSAGE_LENGTH = 4000;
const MAX_SESSION_ID_LENGTH = 160;
const DAY_MS = 24 * 60 * 60_000;
/** Anonymous chats (the site widget, a loan officer's page) are paid model calls with no sign-in. */
const ANON_DAILY_MESSAGES_PER_VISITOR = 300;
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
  const overall = rateLimit("assistant-anon-day:all", anonDailyCap(), DAY_MS);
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

  return {
    ok: true,
    body: {
      mode,
      message,
      sessionId: optionalString(data.sessionId, MAX_SESSION_ID_LENGTH),
      funnelSource: optionalString(data.funnelSource, 160),
      officerSlug: mode === "lead_qualification" ? optionalString(data.officerSlug, 120) : undefined,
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
    const parsed = await parseJsonBody(request);
    if (!parsed.ok) return jsonError(parsed.error, 400, parsed.code ?? "INVALID_JSON");

    const validated = validateBody(parsed.data);
    if (!validated.ok) return jsonError(validated.error, 400, validated.code);

    const { mode, message, sessionId, funnelSource, officerSlug } = validated.body;

    let userId: string | undefined;
    let userEmail: string | undefined;
    let paidPlan: boolean | undefined;
    if (mode === "mlo_dashboard") {
      const session = await getSession();
      if (!session) return jsonError("Sign in to use the dashboard assistant.", 401, "UNAUTHENTICATED");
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

    const result = await runAssistantTurn({
      mode,
      visitorKey: mode === "public_site" ? visitorKeyFor(request) : undefined,
      sessionId,
      userId,
      userEmail,
      paidPlan,
      funnelSource,
      officerSlug,
      userMessage: message,
    });

    // Lead scores, summaries and lead ids are for the loan officer, never a visitor's browser.
    // The dashboard (and an admin previewing the borrower chat) still get them.
    const { summary, leadScore, recommendedAction, borrowerLeadId, crmLeadId, ...publicResult } = result;
    const internalAllowed = mode === "mlo_dashboard" || (await getSession())?.role === "admin";
    return NextResponse.json({
      ok: true,
      ...publicResult,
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
        ? { handledBy: chatHandledBy(sessionId), handlerName: chatHandlerName(sessionId) }
        : {}),
    });
  } catch (error) {
    logApiError("/api/assistant/chat GET", error);
    return jsonError("Couldn't load the conversation.", 500, "ASSISTANT_HISTORY_FAILED");
  }
}
