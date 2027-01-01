import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, it } from "node:test";
import type { SendEmailInput } from "./email";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ypn-watch-"));
process.env.LOANPILOT_DATA_DIR = dataDir;
process.env.SESSION_SECRET = "test-secret-for-watches";

const DAY = 86_400_000;
/** 10 AM Pacific. */
const START = new Date("2026-12-31T18:00:00Z");
const csv = (rows: Array<[string, number]>) => `observation_date,X\n${rows.map(([d, v]) => `${d},${v}`).join("\n")}\n`;
const Q2 = csv([["2025-04-01", 200], ["2025-07-01", 202], ["2026-04-01", 206]]);
const Q3 = csv([["2025-04-01", 200], ["2025-07-01", 200], ["2026-04-01", 206], ["2026-07-01", 210]]);

describe("Watch my neighborhood", async () => {
  const alerts = await import("./neighborhood-alerts");
  const { readDb, writeDb } = await import("./db");
  const { areaPrices, priceSeriesForZip } = await import("./area-home-prices");
  const { draftOnboardingRecord } = await import("./agent-onboarding");
  const { erasePrivacyData } = await import("./privacy-requests");
  const { sealSnapshot } = await import("./crypto/pii-snapshot");
  after(() => fs.rmSync(dataDir, { recursive: true, force: true }));

  let sent: SendEmailInput[] = [];
  const send = async (input: SendEmailInput) => { sent.push(input); return { sent: true }; };
  const ask = (email: string, zipCode = "93291", extra: object = {}, now = START) => alerts.askToWatch({ email, zipCode, lang: "en", ...extra }, now, send);
  const only = () => readDb().neighborhoodWatches[0];
  const rates = (rate30: number, date: string) => ({ rate30, rate15: 5.5, date });

  beforeEach(() => {
    sent = [];
    delete process.env.NEIGHBORHOOD_ALERTS;
    writeDb((db) => { Object.assign(db, { neighborhoodWatches: [], borrowerLeads: [], consents: [], accounts: [], revenueSubscriptions: [], agentOnboarding: [] }); });
  });

  it("is on by default, and the word off stops the box and every email", async () => {
    assert.equal(alerts.neighborhoodAlertsOn(), true);
    process.env.NEIGHBORHOOD_ALERTS = "off";
    assert.equal(alerts.neighborhoodAlertsOn(), false);
    assert.equal(await ask("ana@example.com"), "off");
    assert.equal(await alerts.runDueNeighborhoodAlerts(START, send, async () => Q3), 0);
    assert.equal(sent.length, 0);
    assert.equal(readDb().neighborhoodWatches.length, 0);
  });

  it("sends nothing monthly until the person presses yes", async () => {
    assert.equal(await ask("ana@example.com"), "ok");
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /confirm/i);
    assert.match(sent[0].html, /\/neighborhood-alerts\?w=/);
    assert.equal(only().status, "pending");
    assert.match(only().textShown, /one email a month/);
    assert.equal(await alerts.runDueNeighborhoodAlerts(new Date(START.getTime() + 13 * DAY), send, async () => Q3), 0);
    assert.equal(sent.length, 1);
    // Nobody answered: the address is forgotten.
    await alerts.runDueNeighborhoodAlerts(new Date(START.getTime() + 15 * DAY), send, async () => Q3);
    assert.equal(readDb().neighborhoodWatches.length, 0);
  });

  it("can't be used to flood an address or find out who is on the list", async () => {
    assert.equal(await ask("ana@example.com"), "ok");
    assert.equal(await ask("ana@example.com"), "ok");
    assert.equal(await ask("ana@example.com", "93292"), "ok");
    assert.equal(sent.length, 1);
    for (let day = 1; day < 10; day += 1) await ask("ana@example.com", "93291", {}, new Date(START.getTime() + day * 1.01 * DAY));
    assert.equal(sent.length, 3);
    alerts.answerWatch(only().id, "yes", START);
    assert.equal(await ask("ana@example.com", "93291", {}, new Date(START.getTime() + 60 * DAY)), "ok");
    assert.equal(sent.length, 3);
  });

  it("keeps nothing counted when the email could not go out", async () => {
    assert.equal(await alerts.askToWatch({ email: "ana@example.com", zipCode: "93291", lang: "en" }, START, async () => ({ sent: false })), "failed");
    assert.equal(await ask("ana@example.com"), "ok");
    assert.equal(sent.length, 1);
  });

  it("opens only with its own signed link, and one stop covers every ZIP code", async () => {
    await ask("ana@example.com");
    await ask("ana@example.com", "93292", {}, new Date(START.getTime() + 2 * DAY));
    const url = new URL(alerts.watchPageUrl(only().id));
    assert.equal(alerts.watchFromLink(url.searchParams.get("w"), url.searchParams.get("t"))?.id, only().id);
    assert.equal(alerts.watchFromLink(url.searchParams.get("w"), "nope"), null);
    assert.equal(alerts.watchFromLink(readDb().neighborhoodWatches[1].id, url.searchParams.get("t")), null);
    alerts.answerWatch(only().id, "yes", START);
    assert.equal(alerts.watcherCount("93291"), 1);
    alerts.answerWatch(only().id, "stop", START);
    assert.deepEqual(readDb().neighborhoodWatches.map((w) => w.status), ["stopped", "stopped"]);
    assert.equal(await alerts.runDueNeighborhoodAlerts(new Date(START.getTime() + 40 * DAY), send, async () => Q3), 0);
  });

  it("sends one email a month, in daytime, with a one-click stop and a labeled estimate", async () => {
    await ask("ana@example.com", "93291", { homeValueUsd: 400_000 });
    alerts.answerWatch(only().id, "yes", START);
    await alerts.runDueNeighborhoodAlerts(START, send, async () => Q2);
    assert.deepEqual(only().basePrice, { seriesId: "ATNHPIUS47300Q", date: "2026-04-01", value: 206 });
    const due = new Date(START.getTime() + 30 * DAY);
    assert.equal(await alerts.runDueNeighborhoodAlerts(new Date(due.getTime() + 10 * 3_600_000), send, async () => Q3), 0, "8 PM Pacific");
    assert.equal(await alerts.runDueNeighborhoodAlerts(due, send, async () => Q3), 1);
    const email = sent.at(-1)!;
    assert.match(email.headers!["List-Unsubscribe"], /\/api\/neighborhood-alerts\/stop\?w=/);
    assert.match(email.html, /the Visalia area were 5\.0% higher than a year earlier \(July to September 2026/);
    assert.match(email.html, /\$400,000 home you told us about would be about <strong>\$408,000<\/strong>/);
    assert.match(email.html, /not an appraisal/);
    assert.match(email.html, /247 N L St/);
    assert.equal(await alerts.runDueNeighborhoodAlerts(new Date(due.getTime() + 300_000), send, async () => Q3), 0);
    assert.equal(only().sent, 1);
  });

  it("tries again the next day when an email fails, and says nothing when there is no news", async () => {
    await ask("ana@example.com");
    alerts.answerWatch(only().id, "yes", START);
    const due = new Date(START.getTime() + 30 * DAY);
    assert.equal(await alerts.runDueNeighborhoodAlerts(due, async () => ({ sent: false }), async () => Q3), 0);
    assert.equal(only().sent, 0);
    assert.equal(only().nextAt, new Date(due.getTime() + DAY).toISOString());
    writeDb((db) => { delete db.neighborhoodWatches[0].lastRate; });
    const before = sent.length;
    assert.equal(await alerts.runDueNeighborhoodAlerts(new Date(due.getTime() + DAY), send, async () => { throw new Error("down"); }), 0);
    assert.equal(sent.length, before);
  });

  it("obeys an unsubscribe the person gave Cerebro on a loan request", async () => {
    await ask("ana@example.com");
    alerts.answerWatch(only().id, "yes", START);
    writeDb((db) => {
      db.borrowerLeads.push({ id: "lead_1", answers: { email: "Ana@Example.com" } } as never);
      db.consents.push({ id: "c1", borrowerLeadId: "lead_1", channel: "email", granted: false, at: START.toISOString(), source: "t" } as never);
    });
    const before = sent.length;
    assert.equal(await alerts.runDueNeighborhoodAlerts(new Date(START.getTime() + 30 * DAY), send, async () => Q3), 0);
    assert.equal(sent.length, before);
    assert.equal(only().status, "stopped");
  });

  it("states the whole example beside a payment, in both languages", async () => {
    await ask("ana@example.com", "93291", { homeValueUsd: 400_000 });
    const watch = { ...only(), lastRate: { rate30: 6.5, date: "2026-12-03" } };
    const facts = { prices: null, rates: rates(6.25, "2026-12-31"), officer: null, mayStatePayment: true };
    const en = alerts.renderWatchEmail(watch, facts)!;
    // $320,000 over 30 years: $2,023 at 6.5%, $1,970 at 6.25%.
    for (const part of ["$1,970", "$53 less than", "$80,000 down (20%)", "a $320,000 loan", "360 equal monthly payments at 6.25%", "not an APR", "not a loan offer, a rate quote", "Property tax and insurance are not included", "not a lender or broker"]) assert.ok(en.html.includes(part), part);
    assert.doesNotMatch(en.subject, /\$|%/);
    const es = alerts.renderWatchEmail({ ...watch, lang: "es" }, facts)!;
    for (const part of ["$53 menos que", "360 pagos mensuales iguales al 6.25%", "no es una tasa de porcentaje anual (APR)", "No es una oferta de préstamo", "YPN USA no es prestamista ni corredor"]) assert.ok(es.html.includes(part), part);
    assert.doesNotMatch(es.html, /\b(the|your|home|loan)\b/);
  });

  it("carries the loan officer's name on a ZIP code they hold, without rates or payments until they turn them on", async () => {
    const at = START.toISOString();
    writeDb((db) => {
      db.accounts.push({ id: "acct_1", email: "lo@example.com", role: "mlo", createdAt: at, source: "stripe_checkout" } as never);
      db.revenueSubscriptions.push({ id: "s1", createdAt: at, startedAt: at, tier: "pro", status: "active", source: "stripe_webhook", ownerEmail: "lo@example.com", claimedZips: ["93291"] } as never);
      db.agentOnboarding.push({ ...draftOnboardingRecord("acct_1", "lo@example.com", at), officerProfile: { fullName: "Lena <Example>", nmlsId: "1234567", phone: "5595550100", slug: "lena", updatedAt: at } });
    });
    const read = async () => Q3;
    const facts = await alerts.watchFacts("93291", START, read);
    assert.equal(facts.mayStatePayment, false);
    await ask("ana@example.com");
    const watch = { ...only(), lastRate: { rate30: 6.5, date: "2026-12-03" } };
    const held = alerts.renderWatchEmail(watch, { ...facts, rates: rates(6.25, "2026-12-31") })!;
    assert.match(held.html, /Lena &lt;Example&gt;/);
    assert.match(held.html, /NMLS #1234567/);
    assert.match(held.html, /has gone down since last time/);
    // Links carry random codes, which can hold any digits.
    assert.doesNotMatch(held.html.replace(/href="[^"]*"/g, ""), /6\.25|6\.50|a month, |360/);
    writeDb((db) => { db.agentOnboarding[0].zipPage = { hideFromAlerts: true, paymentEstimate: true, updatedAt: at }; });
    const hidden = await alerts.watchFacts("93291", START, read);
    assert.equal(hidden.officer, null);
    assert.equal(hidden.mayStatePayment, true);
    assert.equal((await alerts.watchFacts("93292", START, read)).mayStatePayment, true);
  });

  it("falls back to the state's prices, and drops old ones", async () => {
    assert.deepEqual(priceSeriesForZip("93291").map((s) => s.id), ["ATNHPIUS47300Q", "CASTHPI"]);
    assert.deepEqual(priceSeriesForZip("75201").map((s) => s.id), ["TXSTHPI"]);
    const found = await areaPrices("93291", START, async (id) => { if (id !== "CASTHPI") throw new Error("404"); return Q3; });
    assert.equal(found?.series.area.en, "California");
    assert.equal(await areaPrices("93291", new Date("2027-10-01T00:00:00Z"), async () => Q3), null);
  });

  it("encrypts the address at rest and erases it on request", async () => {
    await ask("ana@example.com", "93291", { homeValueUsd: 400_000 });
    process.env.PII_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const sealed = JSON.stringify(sealSnapshot(readDb()).neighborhoodWatches);
    delete process.env.PII_ENCRYPTION_KEY;
    assert.doesNotMatch(sealed, /ana@example|400000/);
    assert.equal(erasePrivacyData({ email: "ANA@example.com" }).removed.neighborhoodWatches, 1);
    assert.equal(readDb().neighborhoodWatches.length, 0);
  });
});
