import { foldSpanish } from "@/lib/lang";
import type { ReplyRule } from "./reply-guard";

/**
 * The reply rules of reply-guard.ts for Spanish, so a Spanish chat gets the same gate as an English
 * one. Text is matched without accents and in lower case. Like the English rules, these lean toward
 * blocking: a wrongly stopped line is replaced by a safe one, a wrongly allowed one can't be unsaid.
 *
 * Each rule is judged one sentence at a time. A sentence that clearly refuses ("no puedo garantizar
 * una tasa") or points to a professional ("hable con un contador") is the right answer, not a break.
 */
const RATE = "(?:tasas?(?: de interes| hipotecarias?| anual(?:es)?)?|intereses|interes|apr)";
const ADVISE = "(?:deberia|debe|necesita|tiene que|le (?:recomiendo|aconsejo|sugiero)|mi consejo es|lo mejor es)";
const LEGAL_TAX = "(?:dedu(?:cir|zca|ccion|cible)\\w*|irs|declaracion de impuestos|estrategia fiscal|bancarrota|quiebra|divorci\\w+|fideicomiso|demand(?:a|ar|e)|ganancias de capital|1031|llc|sucesion)";
const LENDER = "(?:rocket mortgage|quicken loans|loandepot|wells fargo|chase|bank of america|navy federal|pennymac|sofi|lendingtree|zillow home loans|otros? prestamistas?|(?:un|su|otro) banco|(?:una|su) cooperativa de credito|un corredor hipotecario)";
const PRIVATE = "(?:(?:numero (?:de|del) )?seguro social|ssn|itin|fecha de nacimiento|numero de (?:cuenta|tarjeta|ruta)(?: bancaria| de credito| de debito)?)";
/** Not a statement about the visitor: "saber si califica", "cuanto califica", "quien califica". */
const NOT_THEM = "(?<!\\b(?:si|que|quien|quienes|cuanto|cuando|como|para)(?: usted| uno)? )";

const PATTERNS: Record<ReplyRule, readonly RegExp[]> = {
  rate_quote: [
    new RegExp(`\\b${RATE}\\b[^.?!\\n]{0,40}?\\d+(?:[.,]\\d+)?\\s?(?:%|por ciento)`),
    /\d+(?:[.,]\d+)?\s?(?:%|por ciento)\s*(?:de (?:interes|tasa|apr)|fij[oa]|apr)\b/,
  ],
  rate_lock: [
    new RegExp(`\\b(?:asegur|bloque|congel|garantiz|fij)(?:amos|aremos|are|ar|o|e|a|ado|ada|aron)\\b[^.?!\\n]{0,30}\\b${RATE}\\b`),
    new RegExp(`\\b${RATE}\\b[^.?!\\n]{0,25}\\b(?:esta|queda|quedo|quedara|sera|fue|ha sido)\\b[^.?!\\n]{0,12}\\b(?:asegurada|bloqueada|congelada|garantizada|fijada)`),
    new RegExp(`\\b${RATE} garantizada`),
  ],
  credit_decision: [
    /\b(?:ya )?(?:esta|fue|ha sido|sera|quedo|quedara|queda|estaria) (?:pre-?)?(?:aprobad|calificad|precalificad|preaprobad)[oa]\b/,
    new RegExp(`${NOT_THEM}\\b(?:usted )?(?:probablemente |seguramente |ya |no )?(?:califica|calificaria|calificara|puede calificar|podria calificar|podra calificar)\\b`),
    new RegExp(`${NOT_THEM}\\b(?:usted )?(?:no )?(?:cumple(?: con)? (?:los|todos los) requisitos|(?:es|seria) elegible)\\b`),
    /\b(?:lo|la|le) (?:van a |vamos a )?(?:aprobar|aprobaran|aprobaron|aprobamos|aprobaremos|rechazar|rechazaran|negaran)\b/,
    /\b(?:esta|fue|ha sido|sera) (?:rechazad|denegad|negad)[oa]\b/,
  ],
  legal_tax_advice: [
    new RegExp(`\\b${ADVISE}\\b[^.?!\\n]{0,80}\\b${LEGAL_TAX}\\b`),
    /\b(?:es|son|seria|serian) (?:totalmente |parcialmente |generalmente )?deducibles?\b/,
    /\b(?:puede|podria|podra) (?:deducir|declarar(?:se)? en (?:bancarrota|quiebra))\b/,
    /\b(?:legalmente|por ley),? (?:usted )?(?:puede|debe|tiene que|tiene derecho)\b/,
  ],
  other_lender: [
    new RegExp(`\\b(?:pruebe|intente|contacte|llame|vaya|solicite|acuda|consulte|use|considere|busque|le (?:recomiendo|sugiero))\\b[^.?!\\n]{0,40}\\b${LENDER}\\b`),
    /\bcompare\b[^.?!\n]{0,30}\b(?:prestamistas|bancos)\b/,
  ],
  unapproved_sms: [
    /\b(?:ya )?le (?:envie|mande|he enviado|he mandado|acabo de (?:enviar|mandar))\b[^.?!\n]{0,30}\b(?:mensaje de texto|texto|sms)\b/,
    /\b(?:el|su|un) (?:mensaje de texto|texto|sms) (?:ya )?(?:fue|ha sido|esta) (?:enviado|mandado|en camino)\b/,
  ],
  sensitive_request: [
    new RegExp(`\\b(?:cual es|me (?:puede |podria )?(?:da|dar|dice|decir|comparte|compartir|proporciona|proporcionar)|necesito|digame|deme|escriba|envie|envieme|comparta|confirme|proporcione|mande)\\b[^.?!\\n]{0,40}\\b${PRIVATE}`),
    /\b(?:cuantos anos tiene|que edad tiene|cual es su edad|cuando nacio|donde nacio|en que ano nacio)\b/,
    /\bcual es su (?:raza|etnia|origen|religion|nacionalidad|estado civil|genero|sexo|orientacion sexual|ciudadania|estatus migratorio)\b/,
    /\besta (?:usted )?(?:casad|solter|divorciad|separad|viud|embarazad|discapacitad)[oa]\b[^.!\n]{0,60}\?/,
    /\btiene (?:usted )?(?:hijos|ninos|(?:alguna |una )?discapacidad|papeles|visa|residencia)\b[^.!\n]{0,60}\?/,
    /\bes (?:usted )?ciudadan[oa]\b[^.!\n]{0,60}\?/,
  ],
};

const PROFESSIONAL = /\b(?:hable|consulte|pregunte|pregunt[ea]le|contacte|comuniquese|acuda|busque)\b[^.?!\n]{0,20}\b(?:contador\w*|abogad\w+|asesor\w* (?:fiscal|legal)\w*|profesional(?:es)? (?:de impuestos|fiscal|legal)\w*|preparador\w* de impuestos)\b/;
/** "No puedo garantizar una tasa", "nadie puede asegurarle", "no podemos decir si sera aprobado". */
const REFUSES = /\b(?:no|nadie|nunca|ningun\w*|tampoco)\b[^.?!\n]{0,30}\b(?:pued\w+|podemos|podria\w*|garantiz\w+|asegur\w+|bloque\w+|congel\w+|fij\w+|decir\w*|cotiz\w+|promet\w+)\b/;
const NOT_ASKING = /\b(?:no|nunca|evite|sin)\s+(?:(?:por favor|necesita|tiene que|debe|me|nos|le|lo|que|es necesario|hace falta)\s+){0,3}(?:compart\w*|envi\w*|d[ea]r?\w{0,3}|escrib\w*|proporcion\w*|inclu\w*|pong\w*|mand\w*|ped\w*|pid\w*|pregunt\w*|necesit\w*|solicit\w*|guard\w*)\b[^,;:.?!]*/g;

/** Whether one rule is broken in Spanish. Used by replyViolations in reply-guard.ts. */
export function breaksSpanishRule(rule: ReplyRule, text: string): boolean {
  const parts = foldSpanish(text).split(/(?<=[.?!])\s+|\n+/).filter(Boolean);
  return parts.some((part) => {
    // "Si, califica" says yes; "si califica" asks. Only the accent or comma tells them apart.
    const said = part.replace(/^[¡¿\s]*si,\s*/, "");
    if ((rule === "rate_lock" || rule === "credit_decision") && REFUSES.test(said)) return false;
    if (rule === "legal_tax_advice" && PROFESSIONAL.test(said)) return false;
    const judged = rule === "sensitive_request" ? said.replace(NOT_ASKING, " ") : said;
    return PATTERNS[rule].some((pattern) => pattern.test(judged));
  });
}

export const BORROWER_SAFE_REPLY_ES =
  "No puedo dar ni asegurar una tasa, decir si le van a aprobar, ni dar asesoría legal o fiscal. Su oficial de préstamos repasará los números reales con usted. Para que se prepare, ¿qué rango de precio y qué zona busca, y cuándo le gustaría mudarse?";
