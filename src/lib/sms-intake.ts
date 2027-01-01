import { US_STATES } from "@/content/us-states";
import { runAssistantTurn } from "./ai/chat-agent";
import { complianceOfficerOf } from "./ai/follow-up-tools";
import { cerebroPaused } from "./cerebro/configLoader";
import { applyComplianceGuardrails } from "./compliance/guardrails";
import { canContact } from "./consent";
import { readDb, saveChatSession, writeDb } from "./db";
import { isPaidEntitlement, resolveOfficerEntitlement } from "./entitlements";
import { generateId } from "./id";
import { claimKey, isKeyClaimed } from "./idempotency";
import { newLeadConversation } from "./lead-conversation";
import { TEXT_CHAT_SOURCE } from "./live-chat";
import { publicOfficerPageForUser } from "./officer-profile";
import { bookingTextInvite, sendTextMessage } from "./outreach";
import { phoneKey } from "./phone-key";
import { alertOfficerOfLead } from "./push-alerts";
import { removeSensitiveData } from "./sensitive-data";
import { smsIntakeEnabled } from "./sms-ready";
import { isNumberStopped } from "./sms-stops";
import type { BorrowerLeadRecord, ChatSessionRecord } from "./types";

/**
 * Cerebro answering a borrower's text. Off until CEREBRO_SMS_INTAKE_ENABLED=true and texting is set
 * up. Runs only on an ordinary message: STOP, START, HELP and opt-outs in plain words were already
 * handled by src/lib/sms-inbound.ts.
 *
 * It answers only a borrower who is already a lead, agreed to texts, and is inside texting hours
 * where they live. Anyone else gets no automatic answer. When the borrower is a lead, their message
 * is still saved in Live chats and the loan officer is told.
 */

const CONVERSATION_MS = 14 * 86_400_000;
/** Two machines answering each other must run out. */
export const MAX_REPLIES_PER_DAY = 20;
const MAX_REPLY_LENGTH = 480;
/** Marks a conversation whose first text, with the AI introduction and STOP, was delivered to the phone company. */
const INTRO_SENT = "sms_intro_sent";

export { smsIntakeEnabled };

export type SmsIntakeResult =
  | { action: "replied" | "officer_has_it" }
  | { action: "ignored"; reason: "off" | "duplicate" | "empty" | "unknown_number" }
  | { action: "saved_for_officer"; reason: string };

/** Plain text for a phone: links written out, no markdown, cut at the end of a sentence. */
export function smsBody(reply: string): string {
  const plain = reply
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1: $2")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^\s*[-•*]\s+/gm, "")
    .replace(/[*_#`]{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= MAX_REPLY_LENGTH) return plain;
  const cut = plain.slice(0, MAX_REPLY_LENGTH);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return end > 80 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}...`;
}

function conversationFor(lead: BorrowerLeadRecord, now: Date): ChatSessionRecord | undefined {
  const since = now.getTime() - CONVERSATION_MS;
  return readDb()
    .chatSessions.filter((chat) => chat.funnelSource === TEXT_CHAT_SOURCE && chat.borrowerLeadId === lead.id && chat.officerUserId === lead.assignedLoId && Date.parse(chat.updatedAt) >= since)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

/** When our first text, with its offer to book a call, reached this borrower. */
function invitedToBook(lead: BorrowerLeadRecord, now: Date): string | undefined {
  const sent = readDb().followUps.find((job) => job.borrowerLeadId === lead.id && job.plan === "immediate_sms_ack" && job.status === "sent" && job.invitedReply)?.sentAt;
  return sent && now.getTime() - Date.parse(sent) < CONVERSATION_MS ? sent : undefined;
}

/** The two-letter code for a state as the borrower or the model wrote it; null when it can't be read. */
function stateCode(written: string): string | null {
  const text = written.trim();
  if (/^[a-z]{2}$/i.test(text)) return text.toUpperCase();
  return US_STATES.find((state) => state.name.toLowerCase() === text.toLowerCase())?.code ?? null;
}

/**
 * Why Cerebro may not text this borrower back right now, or null when it may. A ZIP code given in
 * the conversation counts as well as the one on the lead: it has to be texting hours in both.
 */
function whyNot(lead: BorrowerLeadRecord, now: Date, givenZip?: string): string | null {
  const db = readDb();
  if (isNumberStopped(db, lead.answers.phone)) return "stopped";
  if (db.borrowerLeads.find((item) => item.id === lead.id)?.outreachPausedAt) return "paused";
  for (const zip of new Set([lead.answers.zip, givenZip ?? lead.answers.zip])) {
    const contact = canContact({ db, borrowerLeadId: lead.id, channel: "sms", zip, now });
    if (!contact.allowed) return contact.reason;
  }
  return null;
}

export async function answerInboundSms(
  input: { from: string; body: string; messageSid?: string },
  deps: { now?: () => Date; send?: typeof sendTextMessage } = {},
): Promise<SmsIntakeResult> {
  const clock = deps.now ?? (() => new Date());
  const send = deps.send ?? sendTextMessage;
  if (!smsIntakeEnabled()) return { action: "ignored", reason: "off" };
  if (!input.body.trim()) return { action: "ignored", reason: "empty" };
  const key = phoneKey(input.from);
  const leads = key ? readDb().borrowerLeads.filter((lead) => phoneKey(lead.answers.phone) === key) : [];
  if (leads.length === 0) return { action: "ignored", reason: "unknown_number" };
  // Without an id a second delivery can't be told from a second message, so it is never answered.
  if (!input.messageSid || !claimKey("sms_intake", input.messageSid).claimed) return { action: "ignored", reason: "duplicate" };

  const now = clock();
  const lead = [...leads].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const officer = readDb().loanOfficers.find((item) => item.id === lead.assignedLoId);
  const page = publicOfficerPageForUser(lead.assignedLoId);

  let session = conversationFor(lead, now);
  if (!session) {
    session = newLeadConversation({ lead, officer: { userId: lead.assignedLoId, slug: page?.slug ?? "" }, source: TEXT_CHAT_SOURCE, now });
    // They may just be answering our first text, so the conversation starts with it.
    const invitedAt = invitedToBook(lead, now);
    if (officer && invitedAt) session.messages.push({ id: generateId("msg"), role: "assistant", content: bookingTextInvite(officer.name), createdAt: invitedAt });
  }
  const leaveForOfficer = (reason: string): SmsIntakeResult => {
    const at = clock().toISOString();
    session.messages.push({ id: generateId("msg"), role: "user", content: removeSensitiveData(input.body.trim()).text.slice(0, 2_000), createdAt: at });
    session.updatedAt = at;
    saveChatSession(session);
    alertOfficerOfLead({ loId: lead.assignedLoId, borrowerLeadId: lead.id, firstAlert: false });
    return { action: "saved_for_officer", reason };
  };

  if (session.handledBy !== "officer") {
    // Whose borrower this is has to be certain before anything answers in an officer's name.
    if (new Set(leads.map((item) => item.assignedLoId)).size > 1) return leaveForOfficer("several_officers");
    if (!officer || !page || !isPaidEntitlement(resolveOfficerEntitlement(officer))) return leaveForOfficer("no_active_officer");
    if (cerebroPaused()) return leaveForOfficer("cerebro_paused");
    const blocked = whyNot(lead, now, session.capturedFields.zip);
    if (blocked) return leaveForOfficer(blocked);
    const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
    if (session.messages.filter((message) => message.role === "assistant" && message.createdAt > dayAgo).length >= MAX_REPLIES_PER_DAY) return leaveForOfficer("daily_limit");
  }

  saveChatSession(session);
  const turn = await runAssistantTurn({ mode: "lead_qualification", sessionId: session.id, userMessage: input.body, funnelSource: TEXT_CHAT_SOURCE });
  if (turn.humanMode || !officer) return { action: "officer_has_it" };

  const failed = (reason: string): SmsIntakeResult => {
    // The transcript must not show an answer the borrower never got.
    writeDb((db) => {
      const stored = db.chatSessions.find((chat) => chat.id === session.id);
      // By id: another text's answer may have been saved, and delivered, since this one.
      if (stored) stored.messages = stored.messages.filter((message) => message.id !== turn.replyMessageId);
    });
    const loId = readDb().borrowerLeads.find((item) => item.id === lead.id)?.assignedLoId ?? lead.assignedLoId;
    alertOfficerOfLead({ loId, borrowerLeadId: lead.id, firstAlert: false });
    return { action: "saved_for_officer", reason };
  };
  if (!turn.providerConfigured || !turn.reply) return failed("no_answer");

  // A new ZIP code or state in this message can move the lead to another loan officer, or put the
  // property where this one isn't licensed. Judge by what is saved now, not by what we started with.
  const current = readDb().borrowerLeads.find((item) => item.id === lead.id);
  if (!current || phoneKey(current.answers.phone) !== key) return failed("lead_changed");
  if (current.assignedLoId !== lead.assignedLoId) return failed("other_officer");
  const { zip: givenZip, state: givenState } = turn.capturedFields;
  // The officer's licenses and plan may have changed meanwhile too.
  const sender = readDb().loanOfficers.find((item) => item.id === current.assignedLoId);
  if (!sender || !isPaidEntitlement(resolveOfficerEntitlement(sender))) return failed("no_active_officer");
  const licensedIn = (state: string | null | undefined) => Boolean(state && sender.licenses?.some((license) => license.state.toUpperCase() === state));
  if (givenState?.trim() && !licensedIn(stateCode(givenState))) return failed("license");

  const draft = smsBody(turn.reply);
  // Until a text has really gone out, each one says it is an AI and how to stop: a saved answer may never have been sent.
  const first = !isKeyClaimed(INTRO_SENT, session.id, clock());
  const guarded = applyComplianceGuardrails({
    text: first ? `Cerebro, AI assistant for ${sender.name}: ${draft} Reply STOP to opt out.` : draft,
    channel: "sms",
    officer: complianceOfficerOf(sender),
    zip: givenZip ?? current.answers.zip,
  });
  // Nobody reads this before it goes, so it needs a known state the officer is licensed in.
  if (guarded.blocked || !licensedIn(guarded.state)) return failed("license");
  // The model took a while: ask again right before sending.
  const blocked = whyNot(current, clock(), givenZip);
  if (blocked) return failed(blocked);
  const sent = await send({ eventId: `sms_intake:${input.messageSid}`, officer: sender, lead: current, to: current.answers.phone as string, body: guarded.text }, clock());
  if (sent.status !== "sent") return failed(sent.status);
  if (first) claimKey(INTRO_SENT, session.id, clock());
  if (turn.handoffRequested) alertOfficerOfLead({ loId: lead.assignedLoId, borrowerLeadId: lead.id, firstAlert: false });
  return { action: "replied" };
}
