import { chatInSpanish } from "@/lib/ai/next-step";
import { canContact, consentTextVersion, latestConsent } from "@/lib/consent";
import { readDb, writeDb, writeDbDurably } from "@/lib/db";
import { escapeHtml, sendEmail, type SendEmailInput, type SendEmailResult } from "@/lib/email";
import { generateId } from "@/lib/id";
import { publicOfficerPageForUser, type PublicOfficerPage } from "@/lib/officer-profile";
import { openHouseForChat } from "@/lib/open-house";
import { signValue, verifySignedValue } from "@/lib/session";
import { MARKETING_SITE_URL } from "@/lib/site";
import type { ChatSessionRecord, DbShape, OpenHouseRecord, PartnerAgentRecord } from "@/lib/types";

/**
 * Real estate agents a loan officer works open houses with, and the one thing they can be sent:
 * a buyer's name and contact details, for one home. Three people have to say yes first:
 *
 * 1. the loan officer adds the agent's email to the open house;
 * 2. the agent presses "Yes, send me these" on the page their one email links to;
 * 3. the buyer presses a button that names the agent and lists exactly what is shared.
 *
 * Nothing about the buyer's finances, price range or chat is ever included. No money, credit or
 * anything of value changes hands for it. An agent's stop counts for every loan officer.
 *
 * On by default: with no agent email typed, nothing here runs. OPEN_HOUSE_AGENT_EMAILS=off stops
 * every email in this file.
 */

const DAY = 86_400_000;
const MAX_INVITES_PER_AGENT = 3;
const MAX_INVITES_PER_OFFICER_PER_DAY = 10;
export const MAX_AGENTS = 200;

type Send = (input: SendEmailInput) => Promise<SendEmailResult>;

export function agentEmailsOn(): boolean {
  return process.env.OPEN_HOUSE_AGENT_EMAILS?.trim().toLowerCase() !== "off";
}

/** A plain address or nothing. One address only: no lists, no display names. */
export function cleanAgentEmail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const email = value.trim().toLowerCase();
  return email.length <= 120 && /^[^\s@<>"',;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : undefined;
}

/** This address told us to stop, for whichever loan officer it was. */
export function agentAskedToStop(db: Pick<DbShape, "partnerAgents">, email: string): boolean {
  return db.partnerAgents.some((agent) => agent.email === email && agent.status === "stopped");
}

export function partnerAgent(id: string | undefined): PartnerAgentRecord | undefined {
  return id ? readDb().partnerAgents.find((agent) => agent.id === id) : undefined;
}

/** The officer's record for this agent: updated when they have one, added when they don't. Null when their list is full. */
export function savePartnerAgent(ownerUserId: string, input: { email: string; name: string; company?: string; license?: string }, now: Date = new Date()): PartnerAgentRecord | null {
  let saved: PartnerAgentRecord | null = null;
  writeDbDurably((db) => {
    const own = db.partnerAgents.filter((agent) => agent.ownerUserId === ownerUserId);
    const existing = own.find((agent) => agent.email === input.email);
    if (existing) {
      Object.assign(existing, { name: input.name, company: input.company, license: input.license });
      saved = existing;
      return;
    }
    if (own.length >= MAX_AGENTS) return;
    saved = { id: generateId("agent"), ownerUserId, createdAt: now.toISOString(), ...input, status: agentAskedToStop(db, input.email) ? "stopped" : "invited", invites: [] };
    db.partnerAgents.push(saved);
  });
  return saved;
}

// ── The agent's own yes, and their stop ──────────────────────────────────────

const token = (id: string) => signValue(`partner-agent:${id}`);

export function agentPageUrl(id: string): string {
  return `${MARKETING_SITE_URL}/open-house/agent?${new URLSearchParams({ a: id, t: token(id) })}`;
}

/** Where mail apps POST for one-click unsubscribe (RFC 8058). */
function agentOneClickStopUrl(id: string): string {
  return `${MARKETING_SITE_URL}/api/open-house/agent?${new URLSearchParams({ a: id, t: token(id) })}`;
}

export function agentFromLink(id: unknown, given: unknown): PartnerAgentRecord | null {
  if (typeof id !== "string" || typeof given !== "string" || !/^[\w-]{1,80}$/.test(id) || !given) return null;
  return verifySignedValue(`partner-agent:${id}`, given) ? partnerAgent(id) ?? null : null;
}

/** Saves the agent's answer to disk before anyone is told it was saved. A stop covers every officer's record of that address. */
export function answerAsAgent(id: string, answer: "yes" | "stop", now: Date = new Date()): void {
  const at = now.toISOString();
  writeDbDurably((db) => {
    const agent = db.partnerAgents.find((item) => item.id === id);
    if (!agent) return;
    if (answer === "yes") {
      agent.status = "confirmed";
      agent.confirmedAt = at;
      delete agent.stoppedAt;
      return;
    }
    for (const same of db.partnerAgents) {
      if (same.email !== agent.email) continue;
      same.status = "stopped";
      same.stoppedAt = at;
    }
  });
}

const shell = (body: string, footer: string) =>
  `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#0f172a;max-width:560px">${body}<p style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:12px;font-size:13px;color:#475569">${footer}</p></div>`;

function footer(agent: PartnerAgentRecord, officer: PublicOfficerPage): string {
  const { fullName, nmlsId, company } = officer.profile;
  return `${escapeHtml(fullName)}, mortgage loan officer, NMLS #${escapeHtml(nmlsId)}${company ? `, ${escapeHtml(company)}` : ""}. Sent by YPN USA, a marketing technology platform, 247 N L St, Dinuba, CA 93618. YPN USA is not a lender or broker. <a href="${escapeHtml(agentPageUrl(agent.id))}">Stop these emails</a>.`;
}

const stopHeaders = (id: string) => ({ "List-Unsubscribe": `<${agentOneClickStopUrl(id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });

export type InviteOutcome = "sent" | "already_answered" | "recently_sent" | "limit" | "off" | "failed";

/** The one email that asks an agent whether they want these at all. Repeats are capped, and never within a day. */
export async function inviteAgent(id: string, home: Pick<OpenHouseRecord, "address">, now: Date = new Date(), send: Send = sendEmail): Promise<InviteOutcome> {
  if (!agentEmailsOn()) return "off";
  const db = readDb();
  const agent = db.partnerAgents.find((item) => item.id === id);
  const officer = agent ? publicOfficerPageForUser(agent.ownerUserId) : null;
  if (!agent || !officer) return "failed";
  if (agent.status !== "invited" || agentAskedToStop(db, agent.email)) return "already_answered";
  const last = agent.invites.at(-1);
  if (last && now.getTime() - Date.parse(last) < DAY) return "recently_sent";
  const today = db.partnerAgents.filter((item) => item.ownerUserId === agent.ownerUserId).flatMap((item) => item.invites).filter((at) => now.getTime() - Date.parse(at) < DAY).length;
  if (agent.invites.length >= MAX_INVITES_PER_AGENT || today >= MAX_INVITES_PER_OFFICER_PER_DAY) return "limit";
  const at = now.toISOString();
  // Counted before it goes out, so two saves at once can't send two.
  writeDbDurably((store) => { store.partnerAgents.find((item) => item.id === id)?.invites.push(at); });
  const name = officer.profile.fullName;
  const result = await send({
    to: agent.email,
    fromName: `${name} via YPN USA`,
    subject: `Open house at ${home.address}: want to know who came by?`,
    headers: stopHeaders(id),
    html: shell(
      `<p>Hi ${escapeHtml(agent.name)},</p><p>${escapeHtml(name)} made a page with financing answers for your open house at <strong>${escapeHtml(home.address)}</strong>. When a visitor agrees to it, we can email you their name, phone number and email, so you know who came by.</p><p>We only do that if you say yes. It's free, and nothing is asked of you in return.</p><p><a href="${escapeHtml(agentPageUrl(id))}" style="display:inline-block;background:#6d28d9;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">Choose yes or no</a></p><p>Not expecting this? You can ignore it.</p>`,
      footer(agent, officer),
    ),
  });
  if (result.sent) return "sent";
  writeDb((store) => {
    const stored = store.partnerAgents.find((item) => item.id === id);
    if (stored) stored.invites = stored.invites.filter((item) => item !== at);
  });
  return "failed";
}

// ── The buyer's yes ──────────────────────────────────────────────────────────

export interface AgentShareOffer {
  agentName: string;
  /** Shown above the two buttons, and stored word for word when the buyer presses yes. */
  wording: string;
}

interface ShareContext {
  home: OpenHouseRecord;
  agent: PartnerAgentRecord;
  officer: PublicOfficerPage;
  /** The chat is in Spanish, so the question is too. */
  spanish: boolean;
  leadId: string;
  buyer: { name: string; email?: string; phone?: string };
}

/** Everything a share needs, or null when any one of the conditions is missing. */
function shareContext(session: ChatSessionRecord | null | undefined): ShareContext | null {
  if (!agentEmailsOn() || session?.mode !== "lead_qualification" || !session.officerUserId || !session.borrowerLeadId) return null;
  const home = openHouseForChat(session.funnelSource, session.officerUserId);
  const agent = partnerAgent(home?.partnerAgentId);
  const officer = publicOfficerPageForUser(session.officerUserId);
  if (!home || !officer || agent?.status !== "confirmed" || agent.ownerUserId !== session.officerUserId) return null;
  const db = readDb();
  const lead = db.borrowerLeads.find((item) => item.id === session.borrowerLeadId);
  const { name, email, phone } = lead?.answers ?? {};
  if (!lead || !name || (!email && !phone)) return null;
  // Someone who said no on any channel, or changed their mind about being contacted, is never passed on.
  if (!canContact({ db, borrowerLeadId: lead.id, channel: "email", legacyConsent: lead.answers.contactConsent === true }).allowed) return null;
  if ((["sms", "call"] as const).some((channel) => latestConsent(db, lead.id, channel)?.granted === false)) return null;
  if (db.agentShares.some((share) => share.borrowerLeadId === lead.id && share.partnerAgentId === agent.id)) return null;
  return { home, agent, officer, spanish: chatInSpanish(session), leadId: lead.id, buyer: { name, ...(email ? { email } : {}), ...(phone ? { phone } : {}) } };
}

function wordingFor({ home, agent, buyer, spanish }: ShareContext): string {
  if (spanish) {
    const datos = [buyer.phone ? "su teléfono" : "", buyer.email ? "su correo electrónico" : ""].filter(Boolean).join(" y ");
    const agente = agent.company ? `${agent.name}, de ${agent.company}` : agent.name;
    return `¿Quiere que ${agente}, agente de esta casa abierta, también tenga sus datos? Si dice que sí, le enviaremos por correo electrónico su nombre, ${datos}, y que usted preguntó por ${home.address}. Puede que le contacte sobre esta casa. No compartimos su rango de precio, ingresos, crédito ni nada más de este chat. Decir que no, no cambia nada en sus preguntas sobre el préstamo.`;
  }
  const contact = [buyer.phone ? "phone number" : "", buyer.email ? "email" : ""].filter(Boolean).join(" and ");
  const who = agent.company ? `${agent.name} of ${agent.company}` : agent.name;
  return `Do you want ${who}, the agent for this open house, to have your details too? If you say yes, we email them your name, your ${contact}, and that you asked about ${home.address}. They may contact you about this home. We don't share your price range, income, credit or anything else from this chat. Saying no changes nothing about your loan questions.`;
}

/** What the chat shows once Cerebro has the buyer's details. Null means show nothing. */
export function agentShareOffer(session: ChatSessionRecord | null | undefined): AgentShareOffer | null {
  const context = shareContext(session);
  return context ? { agentName: context.agent.name, wording: wordingFor(context) } : null;
}

/** Records the buyer's yes and emails the agent. False when it did not go out: nothing is then kept, so they can try again. */
export async function shareWithAgent(session: ChatSessionRecord | null | undefined, wordingShown: string, now: Date = new Date(), send: Send = sendEmail): Promise<boolean> {
  const context = shareContext(session);
  // The yes only counts for the exact words that were on screen.
  if (!context || wordingFor(context) !== wordingShown) return false;
  const { home, agent, officer, buyer, leadId } = context;
  const id = generateId("share");
  writeDbDurably((db) => {
    db.agentShares.push({ id, borrowerLeadId: leadId, partnerAgentId: agent.id, openHouseId: home.id, at: now.toISOString(), textShown: wordingShown, textVersion: consentTextVersion(wordingShown) });
  });
  const rows = [["Name", buyer.name], ["Phone", buyer.phone], ["Email", buyer.email], ["Home", home.address]].filter((row): row is [string, string] => Boolean(row[1]));
  const result = await send({
    to: agent.email,
    fromName: `${officer.profile.fullName} via YPN USA`,
    subject: `Open house visitor: ${home.address}`,
    headers: stopHeaders(agent.id),
    ...(buyer.email ? { replyTo: buyer.email } : {}),
    html: shell(
      `<p>Hi ${escapeHtml(agent.name)},</p><p>Someone who asked about your open house agreed to share their details with you:</p><table cellpadding="6">${rows.map(([label, value]) => `<tr><td><strong>${label}</strong></td><td>${escapeHtml(value)}</td></tr>`).join("")}</table><p>They agreed to be contacted about this home only. Please don't add them to a mailing list.</p>`,
      footer(agent, officer),
    ),
  });
  if (!result.sent) writeDb((db) => { db.agentShares = db.agentShares.filter((share) => share.id !== id); });
  return result.sent;
}
