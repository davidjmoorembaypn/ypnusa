import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { generateId } from "../id";
import type { ChatSessionRecord } from "../types";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-public-agent-tools-"));
process.env.LOANPILOT_DATA_DIR = dataDir;

import { appendBorrowerLead, appendCrmLead, readDb } from "../db";
import { executeMloTool } from "./cerebro-tools";
import { toolsForMode } from "./chat-agent";
import { checkMarketingCompliance } from "./marketing-compliance";
import {
  CREATE_STARTER_KIT_TOOL,
  executeCreateStarterKit,
  executeRequestCallback,
  executeSaveOfficerProspect,
  LOCKED_KIT_PIECES,
  MAX_KITS_PER_SESSION,
} from "./public-agent-tools";

function session(overrides: Partial<ChatSessionRecord> = {}): ChatSessionRecord {
  return {
    id: generateId("chat"),
    mode: "public_site",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [],
    capturedFields: {},
    status: "active",
    ...overrides,
  };
}

const para = (sentence: string, times: number) => Array.from({ length: times }, () => sentence).join(" ");

function goodKitInput(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    officerName: "Maria Lopez",
    city: "Visalia",
    state: "ca",
    zip: "93291",
    facts: "Bilingual, helps first-time buyers, grew up in Tulare County.",
    bio: para("I help families in Visalia buy their first home with clear answers and steady guidance from start to finish.", 4),
    blogTitle: "Buying your first home in Visalia: a step-by-step guide",
    blogOpening: para("Start by looking at your monthly budget and the neighborhoods you love, then talk to a local loan officer about programs that fit.", 3),
    ...extra,
  };
}

describe("checkMarketingCompliance", () => {
  it("flags rates, guarantees, invented track records and invented NMLS numbers", () => {
    const problems = checkMarketingCompliance({
      fields: { bio: "Rates as low as 5.99% APR, guaranteed approval. 20 years of experience. NMLS #123456." },
      facts: "",
    });
    assert.ok(problems.some((p) => p.includes("rate, APR or percentage")));
    assert.ok(problems.some((p) => p.includes("guarantee")));
    assert.ok(problems.some((p) => p.includes("20 years of experience")));
    assert.ok(problems.some((p) => p.includes("NMLS")));
  });

  it("accepts a track record the officer stated and a 30-year mortgage mention", () => {
    const problems = checkMarketingCompliance({
      fields: { bio: "With 12 years of experience I explain 30-year and 15 year loan options in plain words." },
      facts: "I've been a loan officer for 12 years.",
    });
    assert.deepEqual(problems, []);
  });
});

describe("create_starter_kit", () => {
  it("saves a valid kit, adds the disclosure line and returns its page", () => {
    const s = session();
    const out = JSON.parse(executeCreateStarterKit({ toolName: "create_starter_kit", input: goodKitInput({ nmlsId: "1234567" }) }, s));
    assert.equal(out.saved, true);
    assert.match(out.starterKitUrl, /\/starter-kit\/kit_/);
    assert.match(out.bio, /NMLS #1234567 \| Equal Housing Opportunity/);
    const kit = readDb().starterKits.find((item) => item.sessionId === s.id);
    assert.equal(kit?.state, "CA");
    assert.equal(kit?.zip, "93291");
  });

  it("is a preview: only the bio and the blog opening are written, the paid pieces are named", () => {
    const s = session();
    const out = JSON.parse(executeCreateStarterKit({ toolName: "create_starter_kit", input: goodKitInput() }, s));
    assert.equal(out.saved, true);
    assert.ok(out.blogOpening.length > 0);
    assert.deepEqual(out.lockedPieces, [...LOCKED_KIT_PIECES]);
    const kit = readDb().starterKits.find((item) => item.sessionId === s.id);
    assert.equal(kit?.preview, true);
    assert.equal(kit?.gbpDescription, "");
    assert.equal(kit?.gbpPost, "");
    assert.equal(kit?.blogPost, "");
    assert.equal(kit?.welcomeEmailBody, "");
    const schema = CREATE_STARTER_KIT_TOOL.inputSchema as { properties: Record<string, unknown> };
    for (const paidField of ["gbpDescription", "gbpPost", "blogPost", "welcomeEmailBody"]) {
      assert.equal(paidField in schema.properties, false, paidField);
    }
  });

  it("sends problems back instead of saving non-compliant copy", () => {
    const s = session();
    const out = JSON.parse(
      executeCreateStarterKit(
        { toolName: "create_starter_kit", input: goodKitInput({ bio: `${para("Guaranteed approval for every Visalia buyer at the lowest rates.", 5)}` }) },
        s,
      ),
    );
    assert.equal(out.error, "fix_and_retry");
    assert.ok(out.problems.length > 0);
    assert.equal(readDb().starterKits.some((item) => item.sessionId === s.id), false);
  });

  it("caps kits per chat session", () => {
    const s = session();
    for (let i = 0; i < MAX_KITS_PER_SESSION; i++) {
      assert.equal(JSON.parse(executeCreateStarterKit({ toolName: "create_starter_kit", input: goodKitInput() }, s)).saved, true);
    }
    assert.equal(JSON.parse(executeCreateStarterKit({ toolName: "create_starter_kit", input: goodKitInput() }, s)).error, "kit_limit");
  });
});

describe("save_officer_prospect", () => {
  it("refuses without consent and saves one record per chat with it", () => {
    const s = session();
    assert.equal(JSON.parse(executeSaveOfficerProspect({ toolName: "save_officer_prospect", input: { name: "Sam", email: "sam@example.com", consent: false } }, s)).error, "no_consent");
    assert.equal(JSON.parse(executeSaveOfficerProspect({ toolName: "save_officer_prospect", input: { name: "Sam", email: "bad", consent: true } }, s)).error, "contact_required");
    executeSaveOfficerProspect({ toolName: "save_officer_prospect", input: { name: "Sam", email: "sam@example.com", consent: true } }, s);
    executeSaveOfficerProspect({ toolName: "save_officer_prospect", input: { name: "Sam Lee", phone: "(559) 555-0100", consent: true, zip: "93291" } }, s);
    const saved = readDb().officerProspects.filter((item) => item.sessionId === s.id);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].name, "Sam Lee");
    assert.equal(saved[0].phone, "5595550100");
    assert.equal(saved[0].zip, "93291");
  });
});

describe("request_callback", () => {
  function linkedLead(loId: string) {
    const leadId = generateId("lead");
    appendBorrowerLead({
      id: leadId,
      createdAt: new Date().toISOString(),
      assignedLoId: loId,
      qualification: { programScores: {}, leadQuality: "strong", urgency: "high", recommendedNextStep: "Call", rationale: [] },
      crmLeadId: "crm_x",
      answers: { loanProgram: "CONVENTIONAL", name: "Ana Ruiz", phone: "5595550101", contactConsent: true },
    });
    appendCrmLead({
      id: generateId("crm"),
      createdAt: new Date().toISOString(),
      borrowerLeadId: leadId,
      assignedLoId: loId,
      status: "new_ai_routed",
      notes: [],
      qualificationSnapshot: { programScores: {}, leadQuality: "strong", urgency: "high", recommendedNextStep: "Call", rationale: [] },
    });
    return leadId;
  }

  it("needs a linked, consenting lead", () => {
    assert.equal(JSON.parse(executeRequestCallback({ toolName: "request_callback", input: { channel: "phone" } }, session())).error, "not_yet_qualified");
  });

  it("queues one callback and one draft for the officer, never sending", () => {
    const officer = readDb().loanOfficers[0];
    const leadId = linkedLead(officer.id);
    const s = session({
      borrowerLeadId: leadId,
      capturedFields: { name: "Ana Ruiz", phone: "5595550101", consent: true, leadType: "buyer" },
    });
    const first = JSON.parse(executeRequestCallback({ toolName: "request_callback", input: { channel: "text", preferredWindow: "weekday evenings" } }, s));
    assert.equal(first.queued, true);
    executeRequestCallback({ toolName: "request_callback", input: { channel: "text", preferredWindow: "Saturday morning" } }, s);
    const queued = readDb().cerebroActions.filter((action) => action.borrowerLeadId === leadId);
    assert.equal(queued.length, 2);
    assert.ok(queued.every((action) => action.status === "awaiting_approval"));
    const draft = queued.find((action) => action.kind === "follow_up_draft");
    assert.match(draft?.body ?? "", /Saturday morning/);
    assert.match(draft?.body ?? "", /Reply STOP to opt out/);
    assert.equal(readDb().followUps.some((job) => job.borrowerLeadId === leadId), false);
    assert.equal(JSON.parse(executeRequestCallback({ toolName: "request_callback", input: { channel: "email" } }, s)).error, "email_missing");
  });
});

describe("officer queue tools", () => {
  it("lists and approves only the officer's own queued items", async () => {
    const officer = readDb().loanOfficers[0];
    const ctx = { userEmail: officer.email };
    const list = JSON.parse(await executeMloTool({ toolName: "list_queued_actions", input: {} }, ctx));
    assert.ok(list.waitingForYou >= 2);
    const draft = list.items.find((item: { kind: string }) => item.kind === "follow_up_draft");
    const approved = JSON.parse(
      await executeMloTool({ toolName: "decide_queued_action", input: { actionId: draft.id, decision: "approve", editedBody: "Hi Ana, call you Saturday?" } }, ctx),
    );
    assert.equal(approved.ok, true);
    assert.equal(approved.finalText, "Hi Ana, call you Saturday?");
    const again = JSON.parse(await executeMloTool({ toolName: "decide_queued_action", input: { actionId: draft.id, decision: "dismiss" } }, ctx));
    assert.equal(again.error, "already_decided");
    const stranger = JSON.parse(await executeMloTool({ toolName: "list_queued_actions", input: {} }, { userEmail: "nobody@example.com" }));
    assert.equal(stranger.error, "no_officer_profile");
  });
});

describe("toolsForMode", () => {
  it("gives the public site the starter kit, prospect and callback tools, and the officer the queue tools", () => {
    const pub = toolsForMode("public_site").map((tool) => tool.name);
    assert.ok(pub.includes("create_starter_kit") && pub.includes("save_officer_prospect") && pub.includes("request_callback"));
    const lq = toolsForMode("lead_qualification").map((tool) => tool.name);
    assert.ok(lq.includes("request_callback") && !lq.includes("create_starter_kit"));
    const mlo = toolsForMode("mlo_dashboard").map((tool) => tool.name);
    assert.ok(mlo.includes("list_queued_actions") && mlo.includes("decide_queued_action") && !mlo.includes("create_starter_kit"));
  });
});

describe("borrower ZIP routing", () => {
  it("routes a qualified chat lead with the ZIP code it captured", async () => {
    const { linkQualifiedLead } = await import("./chat-agent");
    const { routeLead } = await import("../crm");
    const s = session({
      mode: "lead_qualification",
      status: "qualified",
      capturedFields: { name: "Lee Park", email: "lee@example.com", consent: true, leadType: "buyer", zip: "85004" },
    });
    linkQualifiedLead(s);
    const lead = readDb().borrowerLeads.find((item) => item.id === s.borrowerLeadId);
    assert.equal(lead?.answers.zip, "85004");
    assert.equal(lead?.assignedLoId, routeLead({ program: "CONVENTIONAL", zip: "85004" }).officer.id);
  });
});

describe("fallbackReply", () => {
  it("asks for the next missing borrower detail instead of a dead end", async () => {
    const { fallbackReply } = await import("./chat-agent");
    assert.match(fallbackReply(session({ capturedFields: { leadType: "refinance" } })), /ZIP code/);
    assert.match(fallbackReply(session({ capturedFields: { leadType: "buyer", zip: "93291" } })), /name/);
    assert.match(fallbackReply(session({ capturedFields: { leadType: "buyer", zip: "93291", name: "A", phone: "5595550100" } })), /contact you/);
  });

  it("lets the assistant use the guide after capturing intake", async () => {
    const { runWithTools } = await import("./chat-agent");
    const tools = toolsForMode("public_site");
    let round = 0;
    const provider: Parameters<typeof runWithTools>[0] = {
      name: "fake",
      async generate(request) {
        if (++round === 1) {
          return { text: "", toolCalls: [{ toolName: "capture_lead_qualification", input: { leadType: "buyer" } }], stopReason: "tool_use" };
        }
        assert.ok(!request.tools?.some((tool) => tool.name === "capture_lead_qualification"));
        if (round === 2) {
          assert.ok(request.tools?.some((tool) => tool.name === "mortgage_guide"));
          return { text: "", toolCalls: [{ toolName: "mortgage_guide", input: { question: "How do I verify wire instructions?" } }], stopReason: "tool_use" };
        }
        assert.match(request.messages.at(-1)?.content ?? "", /independently verified/);
        return { text: "Call your settlement agent using a verified number.", toolCalls: [], stopReason: "end_turn" };
      },
    };
    const result = await runWithTools(provider, "sys", [], tools, session(), () => {});
    assert.equal(result.captureCalls.length, 1);
    assert.deepEqual(result.actionCalls.map((call) => call.toolName), ["mortgage_guide"]);
    assert.match(result.text, /settlement agent/);
  });

  it("forces a text answer when the model repeats the removed capture tool", async () => {
    const { runWithTools } = await import("./chat-agent");
    const seen: Array<string | undefined> = [];
    const provider = {
      name: "fake",
      async generate(request: { toolChoice?: string }) {
        seen.push(request.toolChoice);
        return request.toolChoice === "none"
          ? { text: "What's the ZIP code?", toolCalls: [], stopReason: "end_turn" }
          : { text: "", toolCalls: [{ toolName: "capture_lead_qualification", input: {} }], stopReason: "tool_use" };
      },
    };
    const result = await runWithTools(provider, "sys", [{ role: "user", content: "hi" }], toolsForMode("public_site"), session(), () => {});
    assert.equal(result.text, "What's the ZIP code?");
    assert.deepEqual(seen, [undefined, undefined, "none"]);
    assert.equal(result.captureCalls.length, 1);
  });
});

describe("blank model replies", () => {
  const blank = { name: "fake", async generate() { return { text: "", toolCalls: [], stopReason: "end_turn" }; } };

  it("never sends the same backup line twice in a row, and stops asking after two", async () => {
    const { runAssistantTurn } = await import("./chat-agent");
    const { setAiProviderForTests } = await import("./provider");
    setAiProviderForTests(blank);
    try {
      const first = await runAssistantTurn({ mode: "public_site", userMessage: "hi" });
      const second = await runAssistantTurn({ mode: "public_site", sessionId: first.sessionId, userMessage: "I'm a loan officer" });
      const third = await runAssistantTurn({ mode: "public_site", sessionId: first.sessionId, userMessage: "a loan officer!" });
      const fourth = await runAssistantTurn({ mode: "public_site", sessionId: first.sessionId, userMessage: "hello?" });
      assert.match(first.reply, /Are you a loan officer/);
      assert.notEqual(second.reply, first.reply);
      assert.notEqual(third.reply, second.reply);
      assert.doesNotMatch(second.reply, /Are you a loan officer/);
      assert.doesNotMatch(third.reply, /Are you a loan officer/);
      assert.match(third.reply, /support@ypnus\.com/);
      assert.equal(fourth.reply, third.reply);
    } finally {
      setAiProviderForTests(undefined);
    }
  });

  it("keeps asking the next question when the model records details but writes nothing", async () => {
    const { runAssistantTurn } = await import("./chat-agent");
    const { setAiProviderForTests } = await import("./provider");
    const captures = [{ leadType: "buyer" }, { zip: "93291" }, { name: "Ana Ruiz" }, { phone: "5595550100" }];
    let turn = 0;
    let calledThisTurn = false;
    setAiProviderForTests({
      name: "fake",
      async generate() {
        if (calledThisTurn) return { text: "", toolCalls: [], stopReason: "end_turn" };
        calledThisTurn = true;
        return { text: "", toolCalls: [{ toolName: "capture_lead_qualification", input: captures[turn] }], stopReason: "tool_use" };
      },
    });
    try {
      const replies: string[] = [];
      let sessionId: string | undefined;
      for (; turn < captures.length; turn++) {
        calledThisTurn = false;
        const result = await runAssistantTurn({ mode: "public_site", sessionId, userMessage: `answer ${turn}` });
        sessionId = result.sessionId;
        replies.push(result.reply);
      }
      assert.match(replies[0], /ZIP code/);
      assert.match(replies[1], /name/);
      assert.match(replies[2], /email or phone/);
      assert.match(replies[3], /contact you/);
    } finally {
      setAiProviderForTests(undefined);
    }
  });

  it("sends the dashboard's ask-again line once, then the support line", async () => {
    const { fallbackReply } = await import("./chat-agent");
    const at = new Date().toISOString();
    const first = fallbackReply(session({ mode: "mlo_dashboard" }));
    const second = fallbackReply(session({ mode: "mlo_dashboard", messages: [{ id: "m1", role: "assistant", content: first, createdAt: at }] }));
    assert.match(first, /ask it again/);
    assert.match(second, /support@ypnus\.com/);
  });

  it("keeps to the support line in a saved chat that ends on the support line as first released", async () => {
    const { fallbackReply } = await import("./chat-agent");
    const at = new Date().toISOString();
    const earlier =
      "I'm having trouble answering in this chat right now, and I don't want to keep you going in circles. Your messages are saved. Please email support@ypnus.com and a person will pick it up.";
    const question = fallbackReply(session({}));
    const reply = fallbackReply(
      session({
        messages: [
          { id: "m1", role: "assistant", content: question, createdAt: at },
          { id: "m2", role: "user", content: "a buyer", createdAt: at },
          { id: "m3", role: "assistant", content: earlier, createdAt: at },
          { id: "m4", role: "user", content: "hello?", createdAt: at },
        ],
      }),
    );
    assert.match(reply, /support@ypnus\.com/);
    assert.doesNotMatch(reply, /messages are saved/);
  });

  it("starts over on the backup lines once the model answers again", async () => {
    const { fallbackReply } = await import("./chat-agent");
    const at = new Date().toISOString();
    const first = fallbackReply(session());
    const messages = [
      { id: "m1", role: "assistant" as const, content: first, createdAt: at },
      { id: "m2", role: "user" as const, content: "a loan officer", createdAt: at },
      { id: "m3", role: "assistant" as const, content: "Welcome! Which ZIP code do you serve?", createdAt: at },
      { id: "m4", role: "user" as const, content: "93720", createdAt: at },
    ];
    assert.equal(fallbackReply(session({ messages })), first);
  });

  it("does not ask a known loan officer whether they are a loan officer", async () => {
    const { fallbackReply } = await import("./chat-agent");
    assert.doesNotMatch(fallbackReply(session({ audience: "officer" })), /Are you a loan officer/);
  });

  it("keeps the tools declared, switched off, on the answer after the last tool round", async () => {
    const { runWithTools } = await import("./chat-agent");
    const tools = toolsForMode("public_site");
    const calls: Array<{ toolChoice?: string; tools: number }> = [];
    const provider: Parameters<typeof runWithTools>[0] = {
      name: "fake",
      async generate(request) {
        calls.push({ toolChoice: request.toolChoice, tools: request.tools?.length ?? 0 });
        return request.toolChoice === "none"
          ? { text: "Here is what I found.", toolCalls: [], stopReason: "end_turn" }
          : { text: "", toolCalls: [{ toolName: "mortgage_guide", input: { question: "What is PMI?" } }], stopReason: "tool_use" };
      },
    };
    const result = await runWithTools(provider, "sys", [{ role: "user", content: "what is PMI?" }], tools, session(), () => {});
    assert.equal(result.text, "Here is what I found.");
    assert.deepEqual(calls.at(-1), { toolChoice: "none", tools: tools.length });
  });
});
