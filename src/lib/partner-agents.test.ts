import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import type { SendEmailInput } from "./email";
import type { ChatSessionRecord } from "./types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-partner-agents-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;
delete process.env.OPEN_HOUSE_AGENT_EMAILS;

const EMAIL = "pat@example.com";
/** The email without its link addresses, whose random codes can hold any digits. */
const readable = (html: string) => html.replace(/href="[^"]*"/g, "");

describe("open house agents", async () => {
  const { readDb, writeDb } = await import("./db");
  const profile = await import("./officer-profile");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  const { openHouseSource, parseOpenHouse, saveOpenHouse } = await import("./open-house");
  const { recordOptOutAllChannels } = await import("./consent");
  const { erasePrivacyData } = await import("./privacy-requests");
  const agents = await import("./partner-agents");

  let mail: SendEmailInput[] = [];
  const send = async (input: SendEmailInput) => { mail.push(input); return { sent: true }; };
  const broken = async () => ({ sent: false, reason: "down" });
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  function officer(id: string, zip: string) {
    const now = new Date().toISOString();
    const email = `${id}@example.com`;
    writeDb((db) => {
      db.accounts.push({ id, email, role: "mlo", createdAt: now, source: "stripe_checkout" });
      db.revenueSubscriptions.push({ id: `sub_${id}`, createdAt: now, startedAt: now, tier: "growth", status: "active", source: "stripe_webhook", ownerEmail: email, claimedZips: [zip] });
      db.agentOnboarding.push({ ...draftOnboardingRecord(id, email, now), officerProfile: { fullName: "Lena Officer", nmlsId: "1234567", phone: "5595550100", slug: profile.officerSlug("Lena Officer", id), updatedAt: now } });
    });
  }

  /** A confirmed agent, one home, and a chat whose buyer agreed to be contacted by the loan officer. */
  function scene(status: "yes" | "stop" | null = "yes") {
    const agent = agents.savePartnerAgent("acct_lo", { email: EMAIL, name: "Pat Lee", company: "Valley Realty" })!;
    if (status) agents.answerAsAgent(agent.id, status);
    const parsed = parseOpenHouse({ address: "100 Example St, Dinuba", priceUsd: "400000", downPaymentPct: "10", ratePct: "6.5", aprPct: "6.75", termYears: "30", taxYearlyUsd: "4400", insuranceYearlyUsd: "1400", partnerName: "Pat Lee" });
    assert.ok(parsed.ok);
    const saved = saveOpenHouse("acct_lo", { ...parsed.input, partnerAgentId: agent.id });
    assert.ok(saved.ok);
    const at = new Date().toISOString();
    writeDb((db) => {
      db.borrowerLeads.push({ id: "lead_1", createdAt: at, assignedLoId: "acct_lo", answers: { loanProgram: "FHA", name: "Sam Buyer", email: "sam@example.com", phone: "5595550111", contactConsent: true, priceRange: "about 380k", estimatedCreditBand: "620-669" } } as never);
    });
    const session = { id: "chat_1", mode: "lead_qualification", createdAt: at, updatedAt: at, officerUserId: "acct_lo", officerSlug: "x", funnelSource: openHouseSource(saved.home), borrowerLeadId: "lead_1", messages: [], capturedFields: {}, status: "qualified" } as ChatSessionRecord;
    return { agent, home: saved.home, session };
  }

  beforeEach(() => {
    mail = [];
    writeDb((db) => {
      Object.assign(db, { agentOnboarding: [], revenueSubscriptions: [], accounts: [], openHouses: [], partnerAgents: [], agentShares: [], borrowerLeads: [], consents: [] });
    });
    officer("acct_lo", "93618");
  });

  it("takes one plain email address and nothing else", () => {
    assert.equal(agents.cleanAgentEmail("  Pat@Example.com "), EMAIL);
    for (const bad of ["", "pat", "a@b", "a@x.com,b@x.com", "Pat <pat@example.com>", "a b@x.com", 4]) assert.equal(agents.cleanAgentEmail(bad), undefined, String(bad));
  });

  it("asks the agent once, not again the same day, and only a signed link can answer", async () => {
    const { agent, home } = scene(null);
    assert.equal(await agents.inviteAgent(agent.id, home, new Date(), send), "sent");
    assert.equal(await agents.inviteAgent(agent.id, home, new Date(), send), "recently_sent");
    assert.equal(mail.length, 1);
    assert.equal(mail[0].to, EMAIL);
    assert.match(mail[0].html, /only do that if you say yes/);
    assert.match(mail[0].headers!["List-Unsubscribe"], /\/api\/open-house\/agent\?/);
    const link = new URL(agents.agentPageUrl(agent.id));
    assert.equal(agents.agentFromLink(agent.id, link.searchParams.get("t"))?.id, agent.id);
    assert.equal(agents.agentFromLink(agent.id, "forged"), null);
  });

  it("does not count an invite that never went out", async () => {
    const { agent, home } = scene(null);
    assert.equal(await agents.inviteAgent(agent.id, home, new Date(), broken), "failed");
    assert.equal(agents.partnerAgent(agent.id)?.invites.length, 0);
  });

  it("honors a stop for every loan officer", async () => {
    const { agent, home } = scene("stop");
    officer("acct_two", "93291");
    const other = agents.savePartnerAgent("acct_two", { email: EMAIL, name: "Pat Lee" })!;
    assert.equal(other.status, "stopped");
    assert.equal(await agents.inviteAgent(other.id, home, new Date(), send), "already_answered");
    assert.equal(await agents.inviteAgent(agent.id, home, new Date(), send), "already_answered");
    assert.equal(mail.length, 0);
  });

  it("offers nothing until the agent said yes", () => {
    assert.equal(agents.agentShareOffer(scene(null).session), null);
  });

  it("shares only name, contact details and the home, after the buyer agrees to the words shown", async () => {
    const { session } = scene();
    const offer = agents.agentShareOffer(session);
    assert.ok(offer);
    assert.match(offer.wording, /Pat Lee of Valley Realty/);
    assert.match(offer.wording, /your name, your phone number and email/);
    assert.equal(await agents.shareWithAgent(session, "Yes", new Date(), send), false, "different words are not a yes");
    assert.equal(await agents.shareWithAgent(session, offer.wording, new Date(), send), true);
    assert.equal(mail.length, 1);
    assert.match(mail[0].html, /Sam Buyer[\s\S]*5595550111[\s\S]*sam@example\.com[\s\S]*100 Example St/);
    assert.doesNotMatch(readable(mail[0].html), /380k|620|FHA|400,?000/);
    assert.equal(readDb().agentShares[0].textShown, offer.wording);
    assert.equal(agents.agentShareOffer(session), null, "asked and sent once");
    assert.equal(await agents.shareWithAgent(session, offer.wording, new Date(), send), false);
  });

  it("asks in Spanish when the chat is in Spanish, and names the same details", async () => {
    const { session } = scene();
    session.language = "es";
    const offer = agents.agentShareOffer(session);
    assert.match(offer!.wording, /^¿Quiere que Pat Lee, de Valley Realty/);
    assert.match(offer!.wording, /su nombre, su teléfono y su correo electrónico, y que usted preguntó por 100 Example St/);
    assert.equal(await agents.shareWithAgent(session, offer!.wording, new Date(), send), true);
    assert.equal(readDb().agentShares[0].textShown, offer!.wording);
  });

  it("keeps no record of a share that did not go out", async () => {
    const { session } = scene();
    const { wording } = agents.agentShareOffer(session)!;
    assert.equal(await agents.shareWithAgent(session, wording, new Date(), broken), false);
    assert.equal(readDb().agentShares.length, 0);
    assert.ok(agents.agentShareOffer(session));
  });

  it("never passes on a buyer who opted out, and stops when switched off", () => {
    const { session } = scene();
    process.env.OPEN_HOUSE_AGENT_EMAILS = "off";
    assert.equal(agents.agentShareOffer(session), null);
    delete process.env.OPEN_HOUSE_AGENT_EMAILS;
    assert.ok(agents.agentShareOffer(session));
    recordOptOutAllChannels("lead_1", "test");
    assert.equal(agents.agentShareOffer(session), null);
  });

  describe("shared market pages", async () => {
    const pages = await import("./partner-pages");
    const invited = () => {
      const agent = agents.savePartnerAgent("acct_lo", { email: EMAIL, name: "Pat Lee", company: "Valley Realty" })!;
      const opened = pages.openPartnerPage("acct_lo", agent.id, "93618");
      assert.ok(opened.ok);
      return { id: agent.id, slug: opened.agent.pageSlug! };
    };

    it("names the agent only after their own yes in the portal, and never after a stop", async () => {
      const { id, slug } = invited();
      assert.equal(await agents.inviteAgent(id, null, new Date(), send), "sent");
      assert.match(mail[0].html, /only if you say yes/);
      assert.match(mail[0].html, /\/partner\/portal\?/);
      assert.equal(pages.publicPartnerPage(slug), null);
      agents.answerAsAgent(id, "yes");
      assert.equal(pages.publicPartnerPage(slug), null, "a yes to open house emails is not a yes to this page");
      agents.answerAsAgent(id, "yes", new Date(), true);
      assert.equal(pages.publicPartnerPage(slug)?.agent.id, id);
      assert.equal(await agents.inviteAgent(id, null, new Date(Date.now() + 3 * 86_400_000), send), "already_answered");
      agents.answerAsAgent(id, "stop");
      assert.equal(pages.publicPartnerPage(slug), null);
      agents.answerAsAgent(id, "yes");
      assert.equal(pages.publicPartnerPage(slug), null, "coming back for open houses doesn't put the name back");
    });

    it("only covers the officer's own ZIP codes, comes down with the plan, and stops at the limit", () => {
      const { id, slug } = invited();
      agents.answerAsAgent(id, "yes", new Date(), true);
      assert.deepEqual(pages.openPartnerPage("acct_lo", id, "90210"), { ok: false, reason: "zip" });
      officer("acct_two", "93291");
      assert.deepEqual(pages.openPartnerPage("acct_two", id, "93291"), { ok: false, reason: "not_found" });
      assert.equal(pages.closePartnerPage("acct_two", id), null);
      for (let i = 1; i < pages.MAX_PARTNER_PAGES; i += 1) {
        const next = agents.savePartnerAgent("acct_lo", { email: `a${i}@example.com`, name: "Agent" })!;
        assert.ok(pages.openPartnerPage("acct_lo", next.id, "93618").ok);
      }
      const extra = agents.savePartnerAgent("acct_lo", { email: "last@example.com", name: "Agent" })!;
      assert.deepEqual(pages.openPartnerPage("acct_lo", extra.id, "93618"), { ok: false, reason: "full" });
      writeDb((db) => { db.revenueSubscriptions[0].status = "cancelled"; });
      assert.equal(pages.publicPartnerPage(slug), null);
      assert.equal(pages.closePartnerPage("acct_lo", id), slug);
    });

    it("tells the agent about a buyer only after the buyer's yes, without a home or a finance detail", async () => {
      const { session } = scene();
      const { id, slug } = invited();
      agents.answerAsAgent(id, "yes", new Date(), true);
      const chat = { ...session, funnelSource: pages.partnerSource(slug) };
      const offer = agents.agentShareOffer(chat);
      assert.ok(offer);
      assert.match(offer.wording, /Pat Lee of Valley Realty, the real estate agent on this page/);
      assert.match(offer.wording, /homes in ZIP code 93618/);
      assert.match(offer.wording, /any agent and any lender you like/);
      const enEspanol = agents.agentShareOffer({ ...chat, language: "es" })!.wording;
      assert.match(enEspanol, /casas en el código postal 93618/);
      assert.match(enEspanol, /el agente y el prestamista que quiera/);
      assert.equal(await agents.shareWithAgent(chat, offer.wording, new Date(), send), true);
      assert.match(mail[0].html, /Sam Buyer[\s\S]*Homes in ZIP code 93618/);
      assert.doesNotMatch(readable(mail[0].html), /380k|620|FHA|400,?000|100 Example/);
      assert.equal(readDb().agentShares[0].pageZip, "93618");
      assert.equal(agents.agentShareOffer({ ...chat, funnelSource: "partner-93618-0000000000" }), null);
    });
  });

  it("erases the share with the buyer", async () => {
    const { session } = scene();
    await agents.shareWithAgent(session, agents.agentShareOffer(session)!.wording, new Date(), send);
    assert.equal(erasePrivacyData({ email: "sam@example.com" }).removed.agentShares, 1);
    assert.equal(readDb().agentShares.length, 0);
  });
});
