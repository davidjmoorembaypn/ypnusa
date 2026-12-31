/**
 * The contact question in Spanish, asked word for word and stored with the answer. It covers email
 * and phone calls only. Text messages are left out on purpose: the text opt-in registered with the
 * phone carriers is the English one (src/lib/sms-program.ts), so a yes here never allows a text.
 *
 * Legal wording: change it only with the owner's approval, and have a professional translator or a
 * lawyer read it before texts are ever added.
 */
import type { ConsentChannel } from "@/lib/types";

export const CONTACT_CONSENT_QUESTION_ES =
  "¿Autoriza a YPN USA y al equipo de su oficial de préstamos a enviarle correos electrónicos y a llamarle por teléfono sobre esta solicitud hipotecaria, " +
  "incluso para programar llamadas, enviar recordatorios y dar seguimiento? No tiene que aceptar para recibir ayuda. " +
  "Algunos correos y los documentos del préstamo pueden estar en inglés. " +
  "Términos: ypnus.com/terms-of-service. Privacidad: ypnus.com/privacy-policy (en inglés).";

export const CONSENT_CHANNELS_ES: readonly ConsentChannel[] = ["email", "call"];
