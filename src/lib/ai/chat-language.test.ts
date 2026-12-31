import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readsSpanish } from "@/lib/lang";
import { CONTACT_CONSENT_QUESTION_ES } from "@/lib/i18n-consent-es";
import { chatInSpanish, detectHardship, ensureNextStep, turnDirective } from "./next-step";

const say = (content: string) => ({ id: "m", role: "user" as const, content, createdAt: "2026-12-31T00:00:00.000Z" });

describe("chat language", () => {
  it("knows Spanish from English", () => {
    for (const text of ["Hola", "Quiero comprar una casa", "¿Cuánto necesito?", "busco casa con patio", "tengo mal credito, puedo comprar"]) assert.equal(readsSpanish(text), true, text);
    for (const text of ["I want to buy in Casa Grande", "Los Angeles, CA", "My name is Maria de la Cruz", "no", "con artists scare me", "What do I need for a mortgage?"]) assert.equal(readsSpanish(text), false, text);
  });

  it("goes by the visitor's choice over the way they write", () => {
    assert.equal(chatInSpanish({ messages: [say("Hello, I want to buy")], language: "es" }), true);
    assert.equal(chatInSpanish({ messages: [say("Hola, quiero comprar")], language: "en" }), false);
    assert.equal(chatInSpanish({ messages: [say("Hola, quiero comprar")] }), true);
  });

  it("gives Cerebro the fixed Spanish consent question and the same fair treatment", () => {
    const directive = turnDirective({ mode: "lead_qualification", messages: [], capturedFields: {}, status: "active", language: "es" }, "quiero comprar");
    assert.ok(directive.includes(CONTACT_CONSENT_QUESTION_ES));
    assert.match(directive, /Never ask why they prefer Spanish, where they are from, or about citizenship/);
    assert.doesNotMatch(turnDirective({ mode: "lead_qualification", messages: [], capturedFields: {}, status: "active" }, "I want to buy"), /Spanish/);
  });

  it("adds the next question only in the language of the reply", () => {
    const session = { mode: "lead_qualification" as const, messages: [say("quiero comprar una casa")], capturedFields: { leadType: "buyer" as const } };
    const es = "¿Cuál es el código postal de la casa?";
    assert.ok(ensureNextStep("Con gusto le ayudo con su compra.", { session, nextQuestion: es, neverAppend: [] }).endsWith(es));
    assert.equal(ensureNextStep("Con gusto le ayudo con su compra.", { session, nextQuestion: "What's the ZIP code?", neverAppend: [] }), "Con gusto le ayudo con su compra.");
  });

  it("notices someone in trouble with their home in Spanish", () => {
    assert.deepEqual(detectHardship("Recibí un aviso de ejecución hipotecaria"), ["foreclosure"]);
    assert.deepEqual(detectHardship("Estoy atrasada en mis pagos y no sé qué hacer"), ["payment_trouble"]);
    assert.deepEqual(detectHardship("¿Debería declararme en bancarrota?"), ["bankruptcy"]);
    assert.deepEqual(detectHardship("Quiero comprar una casa embargada"), []);
  });
});
