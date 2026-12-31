import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-intake-es-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
delete process.env.RESEND_API_KEY;

describe("borrower form in Spanish", async () => {
  const { intakeTick } = await import("./intake-engine");
  const { composeFlow, greetingForProgram } = await import("./flows");
  const { intakeText, spanishLine } = await import("./intake-es");
  const { CONTACT_CONSENT_QUESTION_ES } = await import("./i18n-consent-es");
  const { readDb } = await import("./db");
  const { canContact } = await import("./consent");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  it("has Spanish for every question, choice and hint", () => {
    const lines = [greetingForProgram("FHA"), ...composeFlow("FHA").flatMap((step) => [step.prompt, step.placeholder, step.hint, ...(step.chips ?? []).map((chip) => chip.label)])];
    for (const line of lines) if (line) assert.ok(spanishLine(line), line);
  });

  it("has Spanish for every line the form component shows", () => {
    const source = fs.readFileSync(path.join(__dirname, "../components/loanpilot-floating-assistant.tsx"), "utf8");
    const asked = [...source.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"\s*,?\s*\)/g)].map((match) => match[1]);
    assert.ok(asked.length > 25, `found ${asked.length}`);
    for (const line of asked) assert.ok(spanishLine(line), line);
  });

  it("has Spanish for every problem the server can report", () => {
    for (const file of ["intake-coercion.ts", "intake-engine.ts", "intake-pipeline.ts"]) {
      const source = fs.readFileSync(path.join(__dirname, file), "utf8");
      for (const match of source.matchAll(/(?:error: |message: |baseFail\(|assistantMessage: )"([^"]+)"/g)) assert.ok(spanishLine(match[1]), `${file}: ${match[1]}`);
    }
    assert.equal(intakeText("e.g. 500000 must be numeric", "es"), "Escriba solo números.");
    assert.equal(intakeText("Anything at all", "en"), "Anything at all");
  });

  it("runs start to finish in Spanish, and a yes never allows texts", async () => {
    const base = { loanProgram: "FHA", language: "es" as const, funnelSource: "zip-93291" };
    let reply = await intakeTick({ ...base, prefill: { zip: "93291" } });
    assert.match(reply.assistantMessage, /^Hola, soy el asistente/);
    assert.match(reply.assistantMessage, /¿Quiere comprar una casa/);
    const sessionId = reply.sessionId;
    const answers: Record<string, string> = {
      purchaseRefiIntent: "purchase", zip: "93291", occupancy: "primary_residence", targetLoanAmountUsd: "350000", timeline: "1_3_months",
      estimatedCreditBand: "670-739", name: "Ana Prueba", phone: "5595550111", email: "ana@example.com", contactConsent: "true",
    };
    while (reply.activeStep) {
      if (reply.activeStep.field === "zip") assert.deepEqual(reply.activeStep.chips, [{ label: "Sí, 93291", value: "93291" }]);
      const field = reply.activeStep.field;
      reply = await intakeTick({ ...base, sessionId, incoming: { field, rawValue: answers[field] } });
      assert.equal(reply.ok, true, reply.error);
    }
    assert.match(reply.assistantMessage, /^¡Gracias!/);
    const db = readDb();
    const lead = db.borrowerLeads.at(-1)!;
    assert.equal(lead.answers.preferredLanguage, "es");
    const consents = db.consents.filter((record) => record.borrowerLeadId === lead.id && record.granted);
    assert.deepEqual(consents.map((record) => record.channel).sort(), ["call", "email"]);
    assert.ok(consents.every((record) => record.textShown === CONTACT_CONSENT_QUESTION_ES));
    assert.equal(canContact({ db, borrowerLeadId: lead.id, channel: "sms", legacyConsent: true, zip: "93291" }).allowed, false);
  });
});
