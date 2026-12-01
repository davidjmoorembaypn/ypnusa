import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-demo-email-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;

describe("automatic self-serve demo email", async () => {
  const { readDb, appendDemoRequest } = await import("./db");
  const { buildDemoEmail, isDemoRequestSource, retryDemoEmails, sendDemoEmail, selfServeDemoUrl } = await import("./demo-autoreply");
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
});
