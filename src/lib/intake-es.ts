import { CONTACT_CONSENT_QUESTION_ES } from "@/lib/i18n-consent-es";
import { CONTACT_CONSENT_QUESTION } from "@/lib/sms-program";
import type { Lang } from "@/lib/lang";

/**
 * The borrower form in Spanish: every English line it can show, with its translation. The form's
 * logic stays in one place (flows.ts, intake-engine.ts, loanpilot-floating-assistant.tsx) and asks
 * for a line by its English words. intake-es.test.ts fails when a line has no Spanish.
 */
const ES: Readonly<Record<string, string>> = {
  // Questions (flows.ts)
  "Are you looking to purchase a home or refinance an existing mortgage?": "¿Quiere comprar una casa o refinanciar una hipoteca que ya tiene?",
  "Select your goal": "Elija su meta",
  Purchase: "Comprar",
  Refinance: "Refinanciar",
  "Not sure yet": "Todavía no sé",
  "What is the 5-digit ZIP code of the property (or the area where you're buying)?": "¿Cuál es el código postal de 5 dígitos de la propiedad (o de la zona donde quiere comprar)?",
  "e.g. 93720": "ej. 93720",
  "This connects you with a loan officer who serves that ZIP code.": "Así le conectamos con un oficial de préstamos que atiende ese código postal.",
  "How will you use the property?": "¿Cómo va a usar la propiedad?",
  "Live there": "Vivir ahí",
  "Second home": "Segunda casa",
  "Rent it out": "Rentarla",
  "Choose one": "Elija una opción",
  "About what home price or loan amount are you targeting?": "¿Más o menos qué precio de casa o cantidad de préstamo busca?",
  "e.g. 500000": "ej. 500000",
  "A rough estimate is fine.": "Un cálculo aproximado está bien.",
  "When are you hoping to move forward?": "¿Cuándo le gustaría avanzar?",
  "< 30 days": "Menos de 30 días",
  "1-3 months": "1 a 3 meses",
  "3-6 months": "3 a 6 meses",
  "Exploring research mode": "Solo estoy explorando",
  "Choose timing": "Elija cuándo",
  "What is your approximate credit score range?": "¿En qué rango está su puntaje de crédito, más o menos?",
  "Excellent (740+)": "Excelente (740+)",
  "Good (670-739)": "Bueno (670-739)",
  "Fair (620-669)": "Regular (620-669)",
  "Building (<620)": "En construcción (<620)",
  "Prefer not to say": "Prefiero no decirlo",
  "Choose a range": "Elija un rango",
  "Great — last step. Let's grab your contact info: full name, phone, and email.": "Último paso: sus datos de contacto. Nombre completo, teléfono y correo electrónico.",
  "First & last name": "Nombre y apellido",
  "What is the best phone number to reach you?": "¿Cuál es el mejor número de teléfono para llamarle?",
  "(555) 123-9876": "(555) 123-9876",
  "And what is the best email address for your request?": "¿Y cuál es el mejor correo electrónico para su solicitud?",
  "name@example.com": "nombre@example.com",
  [CONTACT_CONSENT_QUESTION]: CONTACT_CONSENT_QUESTION_ES,
  "Yes, contact me": "Sí, pueden contactarme",
  "No, I’ll book here": "No, haré la cita aquí",
  "Hi there, I’m the YPN USA intake assistant. I’ll ask a few quick questions so we can understand what you’re looking for.":
    "Hola, soy el asistente de YPN USA. Le haré unas preguntas rápidas para entender lo que busca.",

  // Problems (intake-coercion.ts, intake-engine.ts, intake-pipeline.ts)
  "Select one of the provided quick replies": "Toque una de las opciones.",
  "Tap one of the quick replies so we capture the LOS nuance verbatim.": "Toque una de las opciones.",
  "Enter the property's 5-digit ZIP code, like 93720.": "Escriba el código postal de 5 dígitos de la propiedad, como 93720.",
  "Provide a workable email—we will encrypt before LOS sync.": "Escriba un correo electrónico válido.",
  "Tap one of the choices.": "Toque una de las opciones.",
  "Please choose the type of home loan you're interested in.": "Elija el tipo de préstamo que le interesa.",
  "This chat timed out. Please refresh the page to start again.": "Esta conversación caducó. Actualice la página para empezar de nuevo.",
  "This chat is already set up for a different loan type. Please refresh the page to start a new one.": "Esta conversación es para otro tipo de préstamo. Actualice la página para empezar una nueva.",
  "You're all set. Pick a time below to book a call with your loan officer.": "Listo. Elija una hora abajo para programar una llamada con su oficial de préstamos.",
  "Something got out of order. Please refresh the page and try again.": "Algo salió de orden. Actualice la página e intente de nuevo.",
  "Please answer the latest question above.": "Conteste la última pregunta de arriba, por favor.",
  "Incomplete borrower profile prevents CRM hydration.": "Faltan algunos datos. Actualice la página e intente de nuevo.",
  "Historical session missing LOS artifacts—restart intake.": "Esta conversación ya no está disponible. Actualice la página para empezar de nuevo.",
  "Too many intake updates — please slow down and try again shortly.": "Demasiados intentos seguidos. Espere un momento e intente de nuevo.",
  "Intake update failed. Please retry.": "No se pudo guardar. Intente de nuevo, por favor.",

  // The form itself (loanpilot-floating-assistant.tsx)
  "Borrower intake": "Solicitud del comprador",
  "Mortgage intake assistant": "Asistente hipotecario",
  "All set — your loan officer will follow up": "Listo: su oficial de préstamos le contactará",
  "Your loan officer will follow up": "Su oficial de préstamos le contactará",
  "Quick conversational intake": "Unas preguntas rápidas",
  "Thanks! Your loan officer will follow up by phone or email.": "¡Gracias! Su oficial de préstamos le contactará por teléfono o correo electrónico.",
  "Consultation times are unavailable right now — try again in a moment.": "No pudimos cargar los horarios. Intente de nuevo en un momento.",
  "The intake tick could not complete.": "No se pudo guardar. Intente de nuevo, por favor.",
  "Connection glitch — retry when you’re back online.": "Falló la conexión. Intente de nuevo cuando tenga internet.",
  "We couldn't reach the server. Please check your connection and try again.": "No pudimos conectar. Revise su conexión e intente de nuevo.",
  "Fill in name, phone, and email to continue.": "Escriba su nombre, teléfono y correo electrónico para continuar.",
  "Please confirm you agree to be contacted.": "Confirme que acepta que le contacten.",
  "Couldn't save your name — try again.": "No pudimos guardar su nombre. Intente de nuevo.",
  "Couldn't save your phone — check the format.": "No pudimos guardar su teléfono. Revise el número.",
  "Couldn't save your email — check the format.": "No pudimos guardar su correo electrónico. Revise que esté bien escrito.",
  "Please finish the questions above before booking a call.": "Termine las preguntas de arriba antes de programar una llamada.",
  "That time was just taken or is no longer open. Please pick another time.": "Esa hora ya no está disponible. Elija otra, por favor.",
  "We couldn't book that time just now. Please try again in a moment.": "No pudimos programar esa hora. Intente de nuevo en un momento.",
  Close: "Cerrar",
  Reset: "Empezar de nuevo",
  Progress: "Avance",
  "Loan type": "Tipo de préstamo",
  "You can change this until you start answering.": "Puede cambiarlo hasta que empiece a contestar.",
  "The intake assistant paused.": "El asistente se detuvo.",
  "Retrying…": "Intentando…",
  "Retry intake": "Intentar de nuevo",
  "Book a call": "Programe una llamada",
  "Your call is booked. Check your email for the confirmation.": "Su llamada está programada. Revise su correo electrónico para ver la confirmación.",
  "Add to Google Calendar": "Agregar a Google Calendar",
  "Add to Outlook": "Agregar a Outlook",
  "Open meeting link": "Abrir el enlace de la reunión",
  "Continue in calendar": "Continuar en el calendario",
  "Full name": "Nombre completo",
  Phone: "Teléfono",
  Email: "Correo electrónico",
  "YPN USA and an assigned loan officer may contact me by email or phone about this request. Texts are asked about separately on the next step.":
    "YPN USA y un oficial de préstamos asignado pueden contactarme por correo electrónico o por teléfono sobre esta solicitud.",
  "Sending…": "Enviando…",
  Continue: "Continuar",
  Send: "Enviar",
  "Your answer": "Su respuesta",
  "Answer the intake assistant": "Escriba su respuesta",
  "Chats are answered by AI and saved so we can respond. Please don’t share sensitive personal or financial details.":
    "Una inteligencia artificial contesta estos chats y los guardamos para poder responderle. No comparta datos personales o financieros delicados.",
  "Privacy Policy": "Política de privacidad (en inglés)",
  "Getting your first question…": "Cargando la primera pregunta…",
};

/** Lines with a name, number or date in them. */
const ES_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/^Yes, (\d{5})$/, "Sí, $1"],
  [/^.+ cannot be blank$/, "Escriba una respuesta para continuar."],
  [/^.+ looks empty$/, "Escriba una respuesta para continuar."],
  [/^.+ must be numeric$/, "Escriba solo números."],
  [/^.+ cannot be negative$/, "Escriba una cantidad mayor que cero."],
  [/^You're all set\. A local loan officer already has your details\. .+$/, "Listo. Un oficial de préstamos local ya tiene sus datos. Si quiere hablar, elija una hora abajo para programar una llamada."],
  [/^You're all set\. Your loan officer already has your details\. .+$/, "Listo. Su oficial de préstamos ya tiene sus datos. Si quiere hablar, elija una hora abajo para programar una llamada."],
  [/^You're all set\. (.+) already has your details\. .+$/, "Listo. $1 ya tiene sus datos. Si quiere hablar, elija una hora abajo para programar una llamada."],
  [/^Thank you, you're all set! A local loan officer will look over .+$/, "¡Gracias! Un oficial de préstamos local revisará sus datos y le contactará pronto. ¿Quiere hablar antes? Elija una hora abajo para programar una llamada."],
  [/^Thank you, you're all set! (.+) will look over .+$/, "¡Gracias! $1 revisará sus datos y le contactará pronto. ¿Quiere hablar antes? Elija una hora abajo para programar una llamada."],
];

/** The Spanish for one line, or undefined when there is none yet. */
export function spanishLine(text: string): string | undefined {
  const exact = ES[text];
  if (exact) return exact;
  for (const [pattern, spanish] of ES_PATTERNS) if (pattern.test(text)) return text.replace(pattern, spanish);
  return undefined;
}

/** One line of the form in the visitor's language. A line with no Spanish yet stays in English rather than vanish. */
export function intakeText(text: string, lang: Lang | undefined): string {
  if (lang !== "es" || !text) return text;
  // A greeting and the first question arrive together, a blank line apart.
  return text.split("\n\n").map((part) => spanishLine(part) ?? part).join("\n\n");
}
