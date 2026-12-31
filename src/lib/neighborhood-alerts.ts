import { areaPrices, type AreaPrices, type ReadSeries } from "@/lib/area-home-prices";
import { borrowerIntakeHref } from "@/lib/borrower-intake-href";
import { consentTextVersion, emailOptedOut } from "@/lib/consent";
import { readDb, writeDb, writeDbDurably } from "@/lib/db";
import { escapeHtml, sendEmail, type SendEmailInput, type SendEmailResult } from "@/lib/email";
import { formatUsd } from "@/lib/format";
import { zipPlace } from "@/lib/geo/zip-geo";
import { monthlyPrincipalAndInterest } from "@/lib/home-calc";
import { generateId } from "@/lib/id";
import type { Lang } from "@/lib/lang";
import { currentMarketRates, type MarketRates } from "@/lib/market-rates";
import { formatUsPhone, officerPagePath, publicOfficerPageForZip, type PublicOfficerPage } from "@/lib/officer-profile";
import { signValue, verifySignedValue } from "@/lib/session";
import { MARKETING_SITE_URL } from "@/lib/site";
import { paidLedgerClaimedZips } from "@/lib/territory";
import type { NeighborhoodWatchRecord } from "@/lib/types";
import { zipMarket } from "@/lib/zip-market";
import { watchWording } from "@/lib/neighborhood-wording";

/**
 * "Watch my neighborhood": one email a month about one ZIP code, to people who asked for it.
 *
 * Nothing goes out until the person has done two things: typed their address beside words that say what
 * they get, and pressed yes on the page linked from the one email that asks. Typing someone else's
 * address therefore sends them that one email and nothing more. A stop covers every ZIP code they
 * watch, and an unsubscribe or STOP they gave Cerebro on a loan request counts here too.
 *
 * What it says: how home prices moved in the metro area or state (a federal index), and how the payment
 * on one example loan moved with Freddie Mac's national average. Never an offer, a rate quote or a value
 * for their own house. On a ZIP code a loan officer holds, the email carries that officer's name, and
 * then it leaves out every rate and payment unless the officer turned the estimate on: an ad that
 * states one has to give an APR (Regulation Z, 12 CFR 1026.24).
 *
 * Email only. The loan officer sees how many people watch their ZIP code, never who.
 */

const DAY = 86_400_000;
export const ALERT_EVERY_DAYS = 30;
const ASK_VALID_DAYS = 14;
const MAX_ASKS_PER_MONTH = 3;
const MAX_ASKS_PER_DAY = 60;
const MAX_ZIPS_PER_EMAIL = 5;
const MAX_WATCHES = 10_000;
const DOWN_PCT = 20;

type Send = (input: SendEmailInput) => Promise<SendEmailResult>;

/** The whole feature: the sign-up box and every email. On unless NEIGHBORHOOD_ALERTS=off (owner, 2026-12-31: "Turn on the emails"). */
export function neighborhoodAlertsOn(): boolean {
  return process.env.NEIGHBORHOOD_ALERTS?.trim().toLowerCase() !== "off";
}

export function cleanWatchEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 120 && /^[^\s@<>"',;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : null;
}

/** A home price in dollars, or undefined when nothing usable was typed. */
export function cleanHomeValue(value: unknown): number | undefined {
  const amount = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[$,\s]/g, "")) : Number.NaN;
  return Number.isFinite(amount) && amount >= 20_000 && amount <= 20_000_000 ? Math.round(amount) : undefined;
}

// ── Links ────────────────────────────────────────────────────────────────────

const token = (id: string) => signValue(`neighborhood-watch:${id}`);
const linkParams = (id: string) => new URLSearchParams({ w: id, t: token(id) });
export const watchPageUrl = (id: string) => `${MARKETING_SITE_URL}/neighborhood-alerts?${linkParams(id)}`;
const oneClickStopUrl = (id: string) => `${MARKETING_SITE_URL}/api/neighborhood-alerts/stop?${linkParams(id)}`;

export function watchFromLink(id: unknown, given: unknown): NeighborhoodWatchRecord | null {
  if (typeof id !== "string" || typeof given !== "string" || !/^[\w-]{1,80}$/.test(id) || !given) return null;
  return verifySignedValue(`neighborhood-watch:${id}`, given) ? readDb().neighborhoodWatches.find((watch) => watch.id === id) ?? null : null;
}

// ── Sign-up, yes and stop ────────────────────────────────────────────────────

export type SignUpOutcome = "ok" | "off" | "busy" | "failed";

/**
 * Saves the request and emails the person a link to confirm it. "ok" says nothing about whether the
 * address was already on the list, so the form can't be used to find out who is.
 */
export async function askToWatch(input: { email: string; zipCode: string; lang: Lang; homeValueUsd?: number }, now: Date = new Date(), send: Send = sendEmail): Promise<SignUpOutcome> {
  if (!neighborhoodAlertsOn()) return "off";
  const at = now.toISOString();
  const recent = (list: string[], days: number) => list.filter((time) => now.getTime() - Date.parse(time) < days * DAY).length;
  const textShown = watchWording(input.lang, input.zipCode);
  let watch: NeighborhoodWatchRecord | null = null;
  let busy = false;
  // Counted before it goes out, so two presses at once can't send two.
  writeDbDurably((db) => {
    const own = db.neighborhoodWatches.filter((item) => item.email === input.email);
    const same = own.find((item) => item.zipCode === input.zipCode);
    if (same?.status === "active") return;
    const asks = own.flatMap((item) => item.asks);
    if (recent(asks, 1) >= 1 || recent(asks, 30) >= MAX_ASKS_PER_MONTH) return;
    if (!same && own.length >= MAX_ZIPS_PER_EMAIL) return;
    if (recent(db.neighborhoodWatches.flatMap((item) => item.asks), 1) >= MAX_ASKS_PER_DAY || (!same && db.neighborhoodWatches.length >= MAX_WATCHES)) {
      busy = true;
      return;
    }
    const details = { lang: input.lang, homeValueUsd: input.homeValueUsd, textShown, textVersion: consentTextVersion(textShown) };
    if (same) {
      Object.assign(same, details, { status: "pending", asks: [...same.asks, at] });
      watch = { ...same };
    } else {
      watch = { id: generateId("watch"), email: input.email, zipCode: input.zipCode, ...details, status: "pending", createdAt: at, asks: [at], sent: 0 };
      db.neighborhoodWatches.push({ ...watch });
    }
  });
  if (busy) return "busy";
  const saved = watch as NeighborhoodWatchRecord | null;
  if (!saved) return "ok";
  const es = saved.lang === "es";
  const url = escapeHtml(watchPageUrl(saved.id));
  const result = await send({
    to: saved.email,
    fromName: "YPN USA",
    subject: es ? `Confirme: noticias mensuales de ${saved.zipCode}` : `Please confirm: monthly updates for ${saved.zipCode}`,
    html: shell(
      es
        ? `<p>Alguien pidió con este correo recibir una vez al mes las noticias del código postal <strong>${saved.zipCode}</strong>: precios de casas y un ejemplo de pago.</p><p>¿Fue usted?</p>${button(url, "Elegir sí o no")}<p>Si no fue usted, no haga nada. No le escribiremos más.</p>`
        : `<p>Someone used this address to ask for a monthly update on ZIP code <strong>${saved.zipCode}</strong>: home prices and an example payment.</p><p>Was that you?</p>${button(url, "Choose yes or no")}<p>If it wasn't you, do nothing. We won't email you again.</p>`,
      footer(saved, null),
    ),
  });
  if (result.sent) return "ok";
  writeDb((db) => {
    const stored = db.neighborhoodWatches.find((item) => item.id === saved.id);
    if (stored) stored.asks = stored.asks.filter((time) => time !== at);
  });
  return "failed";
}

/** Saves the person's answer to disk before anyone is told it was saved. A stop covers every ZIP code they watch. */
export function answerWatch(id: string, answer: "yes" | "stop", now: Date = new Date()): void {
  const at = now.toISOString();
  const rates = currentMarketRates(now);
  writeDbDurably((db) => {
    const watch = db.neighborhoodWatches.find((item) => item.id === id);
    if (!watch) return;
    if (answer === "yes") {
      if (watch.status === "active") return;
      watch.status = "active";
      watch.confirmedAt = at;
      watch.nextAt = new Date(now.getTime() + ALERT_EVERY_DAYS * DAY).toISOString();
      delete watch.stoppedAt;
      delete watch.basePrice;
      if (rates) watch.lastRate = { rate30: rates.rate30, date: rates.date };
      return;
    }
    for (const same of db.neighborhoodWatches) {
      if (same.email !== watch.email) continue;
      same.status = "stopped";
      same.stoppedAt = at;
      delete same.nextAt;
      delete same.homeValueUsd;
    }
  });
}

export function watcherCount(zip: string): number {
  return readDb().neighborhoodWatches.filter((watch) => watch.zipCode === zip && watch.status === "active").length;
}

// ── The monthly email ────────────────────────────────────────────────────────

const shell = (body: string, foot: string) =>
  `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#0f172a;max-width:560px">${body}<p style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:12px;font-size:13px;color:#475569">${foot}</p></div>`;
const button = (url: string, label: string) =>
  `<p><a href="${url}" style="display:inline-block;background:#6d28d9;color:#ffffff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">${label}</a></p>`;

function footer(watch: NeighborhoodWatchRecord, officer: PublicOfficerPage | null): string {
  const es = watch.lang === "es";
  const stop = `<a href="${escapeHtml(watchPageUrl(watch.id))}">${es ? "Dejar de recibir estos correos" : "Stop these emails"}</a>`;
  const who = officer
    ? `${escapeHtml(officer.profile.fullName)}, ${es ? "oficial de préstamos hipotecarios" : "mortgage loan officer"}, NMLS #${escapeHtml(officer.profile.nmlsId)}${officer.profile.company ? `, ${escapeHtml(officer.profile.company)}` : ""}. `
    : "";
  return es
    ? `${who}Enviado por YPN USA, una plataforma de tecnología de marketing, 247 N L St, Dinuba, CA 93618. YPN USA no es prestamista ni corredor. Solo tecnología de marketing: no es un compromiso de préstamo. ${stop}.`
    : `${who}Sent by YPN USA, a marketing technology platform, 247 N L St, Dinuba, CA 93618. YPN USA is not a lender or broker. Marketing technology only, not a commitment to lend. ${stop}.`;
}

const pct = (n: number) => `${Math.abs(n).toFixed(1)}%`;
const longDate = (iso: string, lang: Lang) => new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

function quarterName(date: string, lang: Lang): string {
  const start = new Date(date);
  const month = (d: Date) => new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", { month: "long", timeZone: "UTC" }).format(d);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 2, 1));
  return lang === "es" ? `de ${month(start)} a ${month(end)} de ${start.getUTCFullYear()}` : `${month(start)} to ${month(end)} ${start.getUTCFullYear()}`;
}

export interface WatchFacts {
  prices: AreaPrices | null;
  rates: MarketRates | null;
  officer: PublicOfficerPage | null;
  /** May this email state a rate and a payment? */
  mayStatePayment: boolean;
}

/** Null when there is no news worth an email: no current price figure and no payment to compare. */
export function renderWatchEmail(watch: NeighborhoodWatchRecord, facts: WatchFacts): { subject: string; html: string } | null {
  const { prices, rates, officer, mayStatePayment } = facts;
  const es = watch.lang === "es";
  const say = (en: string, spanish: string) => (es ? spanish : en);
  const h2 = (text: string) => `<h2 style="font-size:18px;margin:24px 0 6px">${text}</h2>`;
  const parts: string[] = [];
  let headline = "";

  if (prices?.yearAgo) {
    const area = es ? prices.series.area.es : prices.series.area.en;
    const change = (prices.latest.value / prices.yearAgo.value - 1) * 100;
    const flat = Math.abs(change) < 0.05;
    const quarter = quarterName(prices.latest.date, watch.lang);
    headline = flat
      ? say("home prices are about the same as a year ago", "los precios de las casas siguen casi igual que hace un año")
      : change > 0
        ? say(`home prices are up ${pct(change)} in a year`, `los precios de las casas subieron ${pct(change)} en un año`)
        : say(`home prices are down ${pct(change)} in a year`, `los precios de las casas bajaron ${pct(change)} en un año`);
    parts.push(
      h2(say("Home prices", "Precios de las casas")),
      `<p>${say(
        `Home prices in ${area} ${flat ? "were about the same as" : change > 0 ? `were ${pct(change)} higher than` : `were ${pct(change)} lower than`} a year earlier (${quarter}, the newest figure from the Federal Housing Finance Agency).`,
        `En ${area}, los precios de las casas ${flat ? "estaban casi igual que" : change > 0 ? `estaban ${pct(change)} más altos que` : `estaban ${pct(change)} más bajos que`} un año antes (${quarter}, el dato más reciente de la Agencia Federal de Financiamiento de la Vivienda, FHFA).`,
      )}</p>`,
    );
    const base = watch.basePrice;
    if (watch.homeValueUsd && base?.seriesId === prices.series.id && base.date < prices.latest.date) {
      const value = Math.round((watch.homeValueUsd * prices.latest.value) / base.value / 1_000) * 1_000;
      parts.push(
        `<p>${say(
          `The ${formatUsd(watch.homeValueUsd)} home you told us about would be about <strong>${formatUsd(value)}</strong> if it moved with the area. This is an estimate from an area average, not an appraisal: your home can be worth more or less.`,
          `La casa de ${formatUsd(watch.homeValueUsd)} que nos indicó valdría cerca de <strong>${formatUsd(value)}</strong> si hubiera cambiado igual que la zona. Es un estimado basado en un promedio de la zona, no un avalúo: su casa puede valer más o menos.`,
        )}</p>`,
      );
    }
  }

  const before = watch.lastRate;
  const price = watch.homeValueUsd ?? medianHome(watch.zipCode);
  if (rates && before && rates.date > before.date) {
    if (mayStatePayment && price) {
      const loan = price * (1 - DOWN_PCT / 100);
      const was = Math.round(monthlyPrincipalAndInterest(loan, before.rate30, 30));
      const is = Math.round(monthlyPrincipalAndInterest(loan, rates.rate30, 30));
      const diff = is - was;
      const moved = diff === 0 ? say("the same as", "igual que") : diff < 0 ? say(`${formatUsd(-diff)} less than`, `${formatUsd(-diff)} menos que`) : say(`${formatUsd(diff)} more than`, `${formatUsd(diff)} más que`);
      if (diff <= -5) headline = say("the example payment went down", "el pago del ejemplo bajó");
      const example = watch.homeValueUsd
        ? say(`a ${formatUsd(price)} home`, `una casa de ${formatUsd(price)}`)
        : say(`a ${formatUsd(price)} home, the median home value in ${watch.zipCode} (Census, 2019-2023)`, `una casa de ${formatUsd(price)}, el valor mediano en ${watch.zipCode} (Censo, 2019-2023)`);
      parts.push(
        h2(say("Example payment", "Ejemplo de pago")),
        `<p>${say(
          `Principal and interest on our example loan is <strong>${formatUsd(is)}</strong> a month, ${moved} last time (${formatUsd(was)}).`,
          `El capital y los intereses de nuestro préstamo de ejemplo son <strong>${formatUsd(is)}</strong> al mes, ${moved} la vez pasada (${formatUsd(was)}).`,
        )}</p>`,
        `<p>${say(
          `Based on ${example}, ${formatUsd(price - loan)} down (${DOWN_PCT}%), a ${formatUsd(loan)} loan and 360 equal monthly payments at ${rates.rate30.toFixed(2)}%, the national average interest rate for 30-year fixed-rate loans in Freddie Mac's survey of ${longDate(rates.date, "en")}. Last time it was ${before.rate30.toFixed(2)}% (${longDate(before.date, "en")}). That average is not an APR. An APR adds lender fees and is usually higher. Property tax and insurance are not included, so the full payment is higher.`,
          `Con base en ${example}, ${formatUsd(price - loan)} de pago inicial (${DOWN_PCT}%), un préstamo de ${formatUsd(loan)} y 360 pagos mensuales iguales al ${rates.rate30.toFixed(2)}%, el promedio nacional de la tasa de interés para préstamos de tasa fija a 30 años en la encuesta de Freddie Mac del ${longDate(rates.date, "es")}. La vez pasada era ${before.rate30.toFixed(2)}% (${longDate(before.date, "es")}). Ese promedio no es una tasa de porcentaje anual (APR). La APR incluye los cargos del prestamista y normalmente es más alta. No incluye impuesto a la propiedad ni seguro, así que el pago completo es mayor.`,
        )}</p>`,
        `<p>${say(
          "This is not a loan offer, a rate quote or a loan estimate, and no lender or loan officer is offering these terms. Your rate, APR and payment depend on your credit, the home, the loan and the lender.",
          "No es una oferta de préstamo, una cotización de tasa ni una estimación de préstamo oficial, y ningún prestamista ni oficial de préstamos ofrece estas condiciones. Su tasa, su APR y su pago dependen de su crédito, la casa, el préstamo y el prestamista.",
        )}</p>`,
      );
    } else if (!mayStatePayment && rates.rate30 !== before.rate30) {
      const down = rates.rate30 < before.rate30;
      parts.push(
        h2(say("Mortgage rates", "Tasas hipotecarias")),
        `<p>${say(
          `Freddie Mac's national average for 30-year loans has gone ${down ? "down" : "up"} since last time. What you could get depends on your credit, the home, the loan and the lender.`,
          `El promedio nacional de Freddie Mac para préstamos a 30 años ${down ? "bajó" : "subió"} desde la vez pasada. Lo que usted podría obtener depende de su crédito, la casa, el préstamo y el prestamista.`,
        )}</p>`,
      );
      headline ||= say("rates have moved", "las tasas cambiaron");
    }
  }
  if (!parts.length) return null;

  const place = zipPlace(watch.zipCode)?.city;
  const where = place ? `${place} ${watch.zipCode}` : watch.zipCode;
  const contact = officer
    ? `<p style="margin-top:24px"><strong>${escapeHtml(officer.profile.fullName)}</strong>${officer.profile.company ? `, ${escapeHtml(officer.profile.company)}` : ""}<br>${say("Mortgage loan officer", "Oficial de préstamos hipotecarios")}, NMLS #${escapeHtml(officer.profile.nmlsId)}<br>${formatUsPhone(officer.profile.phone)}</p>`
    : "";
  const link = officer ? `${MARKETING_SITE_URL}${officerPagePath(officer.slug)}` : `${MARKETING_SITE_URL}${borrowerIntakeHref(watch.zipCode, undefined, undefined, watch.lang)}`;
  const ask = officer ? say(`Ask ${escapeHtml(officer.profile.fullName)} a question`, `Preguntar a ${escapeHtml(officer.profile.fullName)}`) : say("Ask a local loan officer", "Preguntar a un oficial de préstamos local");
  return {
    subject: `${watch.zipCode}: ${headline || say("your monthly update", "sus noticias del mes")}`,
    html: shell(`<p>${say(`Your monthly update for ${escapeHtml(where)}.`, `Sus noticias del mes para ${escapeHtml(where)}.`)}</p>${parts.join("")}${contact}${button(escapeHtml(link), ask)}`, footer(watch, officer)),
  };
}

function medianHome(zip: string): number | undefined {
  const market = zipMarket(zip);
  return market?.medianHomeValue && !market.homeValueTopCoded ? market.medianHomeValue : undefined;
}

export async function watchFacts(zip: string, now: Date, read?: ReadSeries): Promise<WatchFacts> {
  const held = paidLedgerClaimedZips().has(zip);
  const page = held ? publicOfficerPageForZip(zip) : null;
  return {
    prices: await areaPrices(zip, now, read),
    rates: currentMarketRates(now),
    officer: page?.settings?.hideFromAlerts ? null : page,
    mayStatePayment: !held || page?.settings?.paymentEstimate === true,
  };
}

function pacificHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(now));
}

/**
 * Called every 5 minutes. Notes the price index for people who just said yes, clears requests nobody
 * confirmed, and sends at most one due email, 8 AM to 6 PM Pacific. Returns how many went out.
 */
export async function runDueNeighborhoodAlerts(now: Date = new Date(), send: Send = sendEmail, read?: ReadSeries): Promise<number> {
  if (!neighborhoodAlertsOn()) return 0;
  const watches = readDb().neighborhoodWatches;
  const tooOld = (watch: NeighborhoodWatchRecord) => watch.status === "pending" && now.getTime() - Date.parse(watch.asks.at(-1) ?? watch.createdAt) > ASK_VALID_DAYS * DAY;
  if (watches.some(tooOld)) writeDb((db) => { db.neighborhoodWatches = db.neighborhoodWatches.filter((watch) => !tooOld(watch)); });

  const fresh = watches.find((watch) => watch.status === "active" && watch.homeValueUsd && !watch.basePrice && now.getTime() - Date.parse(watch.confirmedAt ?? watch.createdAt) < DAY);
  if (fresh) {
    const prices = await areaPrices(fresh.zipCode, now, read);
    if (prices) writeDb((db) => {
      const stored = db.neighborhoodWatches.find((watch) => watch.id === fresh.id);
      if (stored) stored.basePrice = { seriesId: prices.series.id, ...prices.latest };
    });
  }

  const hour = pacificHour(now);
  if (hour < 8 || hour >= 18) return 0;
  const due = watches
    .filter((watch) => watch.status === "active" && watch.nextAt && Date.parse(watch.nextAt) <= now.getTime())
    .sort((a, b) => Date.parse(a.nextAt!) - Date.parse(b.nextAt!))[0];
  if (!due) return 0;
  const save = (change: (watch: NeighborhoodWatchRecord) => void) => writeDb((db) => {
    const stored = db.neighborhoodWatches.find((watch) => watch.id === due.id);
    if (stored) change(stored);
  });
  if (emailOptedOut(readDb(), due.email)) {
    answerWatch(due.id, "stop", now);
    return 0;
  }
  const facts = await watchFacts(due.zipCode, now, read);
  const later = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  const email = renderWatchEmail(due, facts);
  // No news to give yet: look again in three days, and say nothing.
  if (!email) {
    save((watch) => { watch.nextAt = later(3); });
    return 0;
  }
  // They may have pressed stop while the figures were being read.
  if (readDb().neighborhoodWatches.find((watch) => watch.id === due.id)?.status !== "active") return 0;
  // Moved on before sending, so a crash can't send the same email twice.
  save((watch) => { watch.nextAt = later(ALERT_EVERY_DAYS); });
  const result = await send({
    to: due.email,
    fromName: facts.officer ? `${facts.officer.profile.fullName} via YPN USA` : "YPN USA",
    subject: email.subject,
    html: email.html,
    headers: { "List-Unsubscribe": `<${oneClickStopUrl(due.id)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  }).catch(() => ({ sent: false }));
  save((watch) => {
    if (watch.status !== "active") return;
    if (!result.sent) {
      watch.nextAt = later(1);
      return;
    }
    watch.sent += 1;
    if (facts.rates) watch.lastRate = { rate30: facts.rates.rate30, date: facts.rates.date };
  });
  return result.sent ? 1 : 0;
}
