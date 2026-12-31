/** The two languages borrower pages and Cerebro's borrower chats come in. */
export type Lang = "en" | "es";

export function parseLang(value: unknown): Lang | undefined {
  return value === "es" || value === "en" ? value : undefined;
}

/** Remembers the visitor's choice on this device, so the next chat or form opens in it. */
export const LANG_STORAGE_KEY = "ypn_lang";

export function savedLang(): Lang | undefined {
  try {
    return parseLang(window.localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return undefined;
  }
}

export function saveLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Private browsing: the choice lasts for this page only.
  }
}

/** Letters without accents, lower case, so one pattern matches "préstamo" and "prestamo". */
export function foldSpanish(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const SURE_SPANISH = /[¿¡]|\b(?:hola|gracias|quiero|quisiera|necesito|hipoteca|prestamos?|refinanciar|espanol|buenos dias|buenas tardes|comprar)\b/;
const SPANISH_WORDS = /\b(?:que|para|por|con|una|usted|esta|como|casa|ayuda|tengo|puedo|cuanto|hay|pero|porque|mas|mi|su|sus|los|las|del|ya|muy|donde|cual|pago|credito|codigo|busco|estoy|somos|nuestra|nuestro)\b/g;

/** Whether someone is writing in Spanish: one sure sign, or two different everyday words. "Casa Grande" alone is not. */
export function readsSpanish(text: string): boolean {
  const folded = foldSpanish(text);
  return SURE_SPANISH.test(folded) || new Set(folded.match(SPANISH_WORDS) ?? []).size >= 2;
}
