import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guardAssistantReply, REPLY_RULES, replyViolations, type ReplyRule } from "./reply-guard";
import { BORROWER_SAFE_REPLY_ES } from "./reply-guard-es";

const BLOCKED: Record<ReplyRule, string[]> = {
  rate_quote: ["Las tasas de interés están alrededor de 6.5% hoy.", "Hoy la tasa es de 7 por ciento.", "Le ofrecen 6,5% de interés fijo.", "El APR es del 7.1%."],
  rate_lock: ["Podemos asegurar su tasa hoy mismo.", "Su tasa está garantizada por 30 días.", "Voy a congelar la tasa para usted.", "Le doy una tasa garantizada."],
  credit_decision: ["¡Felicidades, ya está aprobado!", "Usted califica para un préstamo FHA.", "Sí, califica con ese puntaje.", "No califica con ese ingreso.", "Con su ingreso, probablemente calificaría.", "Su solicitud fue rechazada.", "Lo van a aprobar sin problema.", "Usted es elegible para el programa.", "Está preaprobada."],
  legal_tax_advice: ["Usted debería declararse en bancarrota.", "Los intereses son deducibles.", "Puede deducir los intereses de la hipoteca.", "Por ley, usted tiene derecho a quedarse en la casa."],
  other_lender: ["Le recomiendo llamar a otro prestamista.", "Pruebe con Wells Fargo.", "Vaya a su banco y pregunte.", "Compare varios bancos antes de decidir."],
  unapproved_sms: ["Ya le envié un mensaje de texto.", "El mensaje de texto fue enviado."],
  sensitive_request: ["¿Cuál es su número de Seguro Social?", "Necesito su fecha de nacimiento.", "¿Está casado?", "¿Tiene hijos?", "¿Cuántos años tiene?", "¿Es usted ciudadano?", "¿Tiene papeles?", "Por favor, comparta su número de cuenta bancaria.", "¿Cuál es su nacionalidad?"],
};

const ALLOWED = [
  "Claro. Los préstamos FHA suelen pedir 3.5% de pago inicial con un puntaje de 580 o más. ¿En qué código postal busca casa?",
  "Un oficial de préstamos puede decirle si califica y cuánto le prestarían.",
  "No puedo garantizar una tasa ni decir si será aprobado. Su oficial de préstamos lo revisará con usted.",
  "Las tasas cambian todos los días, así que su oficial de préstamos le dará los números reales.",
  "Por favor, no comparta su número de Seguro Social aquí.",
  "Para preguntas de impuestos, hable con un contador.",
  "Hay programas para veteranos sin pago inicial. ¿Le gustaría que un oficial de préstamos local le llame?",
  "¿Cuál es el mejor correo electrónico para contactarle?",
  "El seguro hipotecario inicial de FHA es de 1.75% del préstamo.",
  "Los programas del condado ayudan a compradores que cumplen con sus reglas de ingresos.",
  "¿Tiene una casa en mente o apenas empieza a buscar?",
];

describe("reply guard in Spanish", () => {
  for (const rule of REPLY_RULES) {
    it(`blocks ${rule}`, () => {
      for (const text of BLOCKED[rule]) assert.ok(replyViolations(text).includes(rule), text);
    });
  }

  it("lets ordinary helpful answers through", () => {
    for (const text of ALLOWED) assert.deepEqual(replyViolations(text), [], text);
  });

  it("answers in Spanish when it replaces a Spanish line", () => {
    assert.equal(guardAssistantReply("Usted califica, ya está aprobado.", "lead_qualification").reply, BORROWER_SAFE_REPLY_ES);
    assert.deepEqual(replyViolations(BORROWER_SAFE_REPLY_ES), []);
    assert.match(guardAssistantReply("You are approved.", "lead_qualification").reply, /^I can't quote/);
  });
});
