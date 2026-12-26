import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { FOUNDER_LICENSE } from "./founder-license";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-demo-email-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;

describe("automatic self-serve demo email", async () => {
  const { readDb, appendDemoRequest } = await import("./db");
  const { buildDemoEmail, buildEquityAckEmail, buildFormReplyEmail, confirmFormEmail, emailConsentFrom, formConfirmUrl, formFollowupEnabled, isDemoRequestSource, retryDemoEmails, sendDemoEmail, sendEquityAckEmail, selfServeDemoUrl } = await import("./demo-autoreply");
  const { appendPropertyEvaluation } = await import("./db");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  type Sent = { to: string; subject: string; html: string };
  function recorder(result: { sent: boolean; reason?: string }) {
    const sent: Sent[] = [];
    const send = async (input: Sent) => {
      sent.push(input);
      return result;
    };
    return { sent, send: send as never };
  }
  function add(id: string, extra: Record<string, unknown> = {}) {
    appendDemoRequest({ id, createdAt: new Date().toISOString(), name: "Pat Example", workEmail: `${id}@example.com`, status: "new", ...extra });
  }

  it("treats contact messages and newsletter sign-ups as not demo requests", () => {
    assert.equal(isDemoRequestSource("hero"), true);
    assert.equal(isDemoRequestSource(undefined), true);
    assert.equal(isDemoRequestSource("contact_page"), false);
    assert.equal(isDemoRequestSource("mlo_hub_briefing"), false);
  });

  it("links the demo and the free sign-up with the requester's ZIP code, and offers no call", () => {
    const email = buildDemoEmail({ name: "Pat Example", zip: "93618" }, true);
    assert.match(email.html, /Hi Pat,/);
    assert.ok(email.html.includes(selfServeDemoUrl("93618").replace(/&/g, "&amp;")));
    assert.match(email.html, /onboarding%3Fzip%3D93618/);
    assert.match(email.html, /ZIP code 93618 is open/);
    assert.match(email.html, /247 N L St/);
    assert.doesNotMatch(email.html, /schedule|calendar|pick a time/i);
  });

  it("escapes the name", () => {
    assert.match(buildDemoEmail({ name: "<b>x</b>" }, null).html, /Hi &lt;b&gt;x&lt;\/b&gt;,/);
  });

  it("sends once, records it, and never sends again", async () => {
    add("demo_a", { zip: "93618", source: "hero" });
    const { sent, send } = recorder({ sent: true });
    assert.equal(await sendDemoEmail("demo_a", send), true);
    assert.equal(await sendDemoEmail("demo_a", send), true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "demo_a@example.com");
    const record = readDb().demoRequests.find((r) => r.id === "demo_a");
    assert.ok(record?.demoEmailSentAt);
    assert.equal(record?.demoEmailAttempts, 1);
  });

  it("sends nothing for a contact-page message", async () => {
    add("demo_contact", { source: "contact_page" });
    const { sent, send } = recorder({ sent: true });
    assert.equal(await sendDemoEmail("demo_contact", send), false);
    assert.equal(sent.length, 0);
  });

  it("retries a failed first send, but never starts on requests that came in before", async () => {
    add("demo_failed", { source: "hero" });
    add("demo_old_untouched", { source: "hero" });
    const failing = recorder({ sent: false, reason: "provider down" });
    assert.equal(await sendDemoEmail("demo_failed", failing.send), false);
    assert.equal(readDb().demoRequests.find((r) => r.id === "demo_failed")?.demoEmailSentAt, undefined);

    const working = recorder({ sent: true });
    assert.equal(await retryDemoEmails(working.send), 1);
    assert.deepEqual(working.sent.map((s) => s.to), ["demo_failed@example.com"]);
    assert.equal(await retryDemoEmails(working.send), 0);
  });

  it("stops retrying after four tries", async () => {
    add("demo_dead", { source: "hero" });
    const failing = recorder({ sent: false });
    await sendDemoEmail("demo_dead", failing.send);
    for (let i = 0; i < 6; i += 1) await retryDemoEmails(failing.send);
    assert.equal(failing.sent.length, 4);
  });

  // --- The other forms: one reply each, only while form follow-up is switched on ---------------

  it("keeps form follow-up off unless the server setting is exactly true", () => {
    assert.equal(formFollowupEnabled({} as NodeJS.ProcessEnv), false);
    assert.equal(formFollowupEnabled({ FORM_FOLLOWUP_ENABLED: "yes" } as unknown as NodeJS.ProcessEnv), false);
    assert.equal(formFollowupEnabled({ FORM_FOLLOWUP_ENABLED: " TRUE " } as unknown as NodeJS.ProcessEnv), true);
  });

  it("counts marketing-email consent only from an email box, never from a phone or text box", () => {
    assert.equal(emailConsentFrom({ emailConsent: true, source: "mlo_hub_briefing" }), true);
    assert.equal(emailConsentFrom({ consent: true, source: "embed_calculator" }), true);
    assert.equal(emailConsentFrom({ consent: true, source: "lo_income_calculator" }), true);
    assert.equal(emailConsentFrom({ consent: true, source: "contact_page" }), false, "the contact page box is about texts and calls");
    assert.equal(emailConsentFrom({ consent: true, source: "hero" }), false, "the claim form box is about this one request");
    assert.equal(emailConsentFrom({ consent: "true", emailConsent: "true", source: "embed_calculator" }), false);
    assert.equal(emailConsentFrom({}), false);
  });

  it("writes a reply for each of the four forms with the postal address, no unverified license number and no promises", () => {
    for (const source of ["contact_page", "mlo_hub_briefing", "embed_calculator", "lo_income_calculator"]) {
      const email = buildFormReplyEmail({ name: "Pat <b>Example</b>", source, message: "Asked for the embeddable calculator. NMLS #123456." });
      assert.ok(email, source);
      assert.match(email.html, /Hi Pat,/);
      assert.match(email.html, /247 N L St/);
      assert.ok(email.html.includes(`YPN USA${FOUNDER_LICENSE.nmlsLabel ? `, ${FOUNDER_LICENSE.nmlsLabel}` : ""}</p>`), source);
      assert.doesNotMatch(email.html, /<b>Example/);
      assert.doesNotMatch(email.html, /DRE|guarantee|pre-?approv|\d(\.\d+)?% (rate|apr)|years/i, source);
    }
    assert.equal(buildFormReplyEmail({ name: "Pat", source: "hero" }), null);
  });

  it("asks for a confirm click only from someone who ticked the email box, and promises no series before it", () => {
    const plain = buildFormReplyEmail({ id: "req_1", name: "Pat", source: "mlo_hub_briefing" });
    assert.doesNotMatch(plain?.html ?? "", /confirm-email|on the list|you'll get/i);
    const ticked = buildFormReplyEmail({ id: "req_1", name: "Pat", source: "mlo_hub_briefing", emailConsent: true });
    assert.ok(ticked?.html.includes(formConfirmUrl("req_1").replace(/&/g, "&amp;")));
    assert.match(ticked?.html ?? "", /If you don't click it, this is the only email you will get/);
    // Already confirmed, or a form with no marketing consent: no confirm link.
    assert.doesNotMatch(buildFormReplyEmail({ id: "req_1", name: "Pat", source: "mlo_hub_briefing", emailConsent: true, emailConfirmedAt: "2026-12-15T00:00:00Z" })?.html ?? "", /confirm-email/);
    assert.doesNotMatch(buildFormReplyEmail({ id: "req_1", name: "Pat", source: "contact_page", emailConsent: true })?.html ?? "", /confirm-email/);
  });

  it("records a confirm click only for a good link on a submission that ticked the email box", () => {
    add("confirm-yes", { source: "embed_calculator", emailConsent: true });
    add("confirm-no-box", { source: "embed_calculator" });
    add("confirm-contact", { source: "contact_page", emailConsent: true });
    const tokenOf = (id: string) => new URL(formConfirmUrl(id)).searchParams.get("t") ?? "";
    const stored = (id: string) => readDb().demoRequests.find((item) => item.id === id);

    assert.equal(confirmFormEmail("confirm-yes", "wrong"), "invalid");
    assert.equal(confirmFormEmail("confirm-yes", tokenOf("confirm-no-box")), "invalid");
    assert.equal(stored("confirm-yes")?.emailConfirmedAt, undefined);
    assert.equal(confirmFormEmail("confirm-no-box", tokenOf("confirm-no-box")), "invalid");
    assert.equal(confirmFormEmail("confirm-contact", tokenOf("confirm-contact")), "invalid");
    assert.equal(confirmFormEmail("no-such-request", tokenOf("no-such-request")), "invalid");

    const first = new Date("2026-12-15T10:00:00Z");
    assert.equal(confirmFormEmail("confirm-yes", tokenOf("confirm-yes"), first), "confirmed");
    assert.equal(confirmFormEmail("confirm-yes", tokenOf("confirm-yes"), new Date("2026-12-16T10:00:00Z")), "confirmed");
    assert.equal(stored("confirm-yes")?.emailConfirmedAt, first.toISOString());
    assert.equal(stored("confirm-no-box")?.emailConfirmedAt, undefined);
  });

  it("sends the embed code they asked for, with their name and NMLS number in it", () => {
    const email = buildFormReplyEmail({ name: "Pat Example", source: "embed_calculator", message: "Asked for the embeddable calculator. NMLS #123456." });
    assert.ok(email);
    assert.match(email.html, /&lt;iframe src=/);
    assert.match(email.html, /embed\/calculator\?name=Pat\+Example&amp;amp;nmls=123456/);
  });

  it("sends a form reply only while switched on, once, and records it", async () => {
    add("form-off", { source: "contact_page" });
    const off = recorder({ sent: true });
    assert.equal(await sendDemoEmail("form-off", off.send), false);
    assert.equal(off.sent.length, 0);
    assert.equal(readDb().demoRequests.find((item) => item.id === "form-off")?.demoEmailAttempts, undefined);

    process.env.FORM_FOLLOWUP_ENABLED = "true";
    try {
      add("form-on", { source: "contact_page" });
      const on = recorder({ sent: true });
      assert.equal(await sendDemoEmail("form-on", on.send), true);
      assert.equal(await sendDemoEmail("form-on", on.send), true);
      assert.equal(on.sent.length, 1);
      assert.equal(on.sent[0].subject, "We got your message");
      assert.ok(readDb().demoRequests.find((item) => item.id === "form-on")?.demoEmailSentAt);

      // A refused send is not recorded as sent, and the retry picks it up.
      add("form-retry", { source: "mlo_hub_briefing" });
      assert.equal(await sendDemoEmail("form-retry", recorder({ sent: false, reason: "down" }).send), false);
      assert.equal(readDb().demoRequests.find((item) => item.id === "form-retry")?.demoEmailSentAt, undefined);
      const retry = recorder({ sent: true });
      await retryDemoEmails(retry.send);
      assert.deepEqual(retry.sent.map((item) => item.to), ["form-retry@example.com"]);
      // The request from before the switch was never attempted, so the retry leaves it alone.
      assert.equal(readDb().demoRequests.find((item) => item.id === "form-off")?.demoEmailSentAt, undefined);
    } finally {
      delete process.env.FORM_FOLLOWUP_ENABLED;
    }
  });

  it("sends no equity acknowledgement to an address that unsubscribed", async () => {
    const { logCrmActivity } = await import("./crm");
    const { recordOptOutAllChannels } = await import("./consent");
    const leadId = logCrmActivity(
      { loanProgram: "FHA", name: "Lee Owner", email: "lee-out@example.com", zip: "93618", contactConsent: true },
      { programScores: {}, leadQuality: "strong", urgency: "high", recommendedNextStep: "Call", rationale: [] },
      readDb().loanOfficers[0].id,
    ).borrowerLeadId;
    recordOptOutAllChannels(leadId, "unsubscribe_link");
    appendPropertyEvaluation({ id: "equity-out", createdAt: new Date().toISOString(), name: "Lee Owner", email: "Lee-Out@example.com", zip: "93618", estimatedHomeValueUsd: 400000, currentMortgageBalanceUsd: 200000, estimatedEquityUsd: 200000, illustrativeCashOutUsd: 120000, estimatedLtvPct: 50, contactConsent: true, source: "equity_snapshot", status: "new" });
    process.env.FORM_FOLLOWUP_ENABLED = "true";
    try {
      const mail = recorder({ sent: true });
      assert.equal(await sendEquityAckEmail("equity-out", mail.send), false);
      assert.equal(mail.sent.length, 0);
    } finally {
      delete process.env.FORM_FOLLOWUP_ENABLED;
    }
  });

  it("acknowledges an equity review request once, only while switched on", async () => {
    const base = { createdAt: new Date().toISOString(), name: "Sam Borrower", zip: "93618", estimatedHomeValueUsd: 400000, currentMortgageBalanceUsd: 200000, estimatedEquityUsd: 200000, illustrativeCashOutUsd: 120000, estimatedLtvPct: 50, contactConsent: true as const, source: "equity_snapshot", status: "new" as const };
    appendPropertyEvaluation({ ...base, id: "equity-1", email: "sam@example.com" });
    const off = recorder({ sent: true });
    assert.equal(await sendEquityAckEmail("equity-1", off.send), false);
    assert.equal(off.sent.length, 0);

    process.env.FORM_FOLLOWUP_ENABLED = "true";
    try {
      assert.equal(await sendEquityAckEmail("equity-1", recorder({ sent: false, reason: "down" }).send), false);
      assert.equal(readDb().propertyEvaluations.find((item) => item.id === "equity-1")?.ackEmailSentAt, undefined);
      // The failed first send is picked up by the retry pass; one never tried is left alone.
      appendPropertyEvaluation({ ...base, id: "equity-untried", email: "untried@example.com" });
      const on = recorder({ sent: true });
      await retryDemoEmails(on.send);
      assert.deepEqual(on.sent.map((item) => item.to), ["sam@example.com"]);
      assert.equal(await sendEquityAckEmail("equity-1", on.send), true);
      assert.equal(on.sent.length, 1);
      assert.equal(await sendEquityAckEmail("equity-missing", on.send), false);
    } finally {
      delete process.env.FORM_FOLLOWUP_ENABLED;
    }
    const email = buildEquityAckEmail("Sam Borrower");
    assert.match(email.html, /not an appraisal/);
    assert.match(email.html, /247 N L St/);
    assert.doesNotMatch(email.html, /text message you|guarantee|pre-?approv/i);
  });
});
