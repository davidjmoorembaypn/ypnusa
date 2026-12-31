import { isRecord, jsonError, jsonOk, logApiError, parseJsonBodyLimited } from "@/lib/http";
import { parseLang } from "@/lib/lang";
import { askToWatch, cleanHomeValue, cleanWatchEmail, neighborhoodAlertsOn } from "@/lib/neighborhood-alerts";
import { zipPlace } from "@/lib/geo/zip-geo";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { email, zip, homeValue?, lang? }: emails the person one link to confirm the monthly neighborhood email. */
export async function POST(request: Request) {
  const body = await parseJsonBodyLimited(request, 2_000);
  const data = body.ok && isRecord(body.data) ? body.data : {};
  const lang = parseLang(data.lang) ?? "en";
  const say = (en: string, es: string) => (lang === "es" ? es : en);
  if (!neighborhoodAlertsOn()) return jsonError(say("This isn't available right now.", "Esto no está disponible por ahora."), 404, "OFF");
  const limited = rateLimit(`neighborhood-alerts:${clientKey(request)}`, 5, 3_600_000);
  if (!limited.ok) {
    return jsonError(say("Too many tries. Please wait an hour and try again.", "Demasiados intentos. Espere una hora e intente de nuevo."), 429, "RATE_LIMITED", { headers: { "Retry-After": String(limited.retryAfter) } });
  }
  const email = cleanWatchEmail(data.email);
  if (!email) return jsonError(say("Check your email address.", "Revise su correo electrónico."), 400, "INVALID");
  const zipCode = typeof data.zip === "string" && /^\d{5}$/.test(data.zip) && zipPlace(data.zip) ? data.zip : null;
  if (!zipCode) return jsonError(say("That ZIP code isn't one we know.", "No reconocemos ese código postal."), 400, "INVALID");
  const homeValueUsd = cleanHomeValue(data.homeValue);
  if (data.homeValue && !homeValueUsd) return jsonError(say("Check the home price, or leave it empty.", "Revise el precio de la casa o déjelo vacío."), 400, "INVALID");
  const notNow = () => jsonError(say("We couldn't send the email just now. Please try again later.", "No pudimos enviar el correo en este momento. Intente más tarde."), 503, "NOT_SENT");
  try {
    return (await askToWatch({ email, zipCode, lang, homeValueUsd })) === "ok" ? jsonOk({}) : notNow();
  } catch (error) {
    logApiError("/api/neighborhood-alerts", error);
    return notNow();
  }
}
